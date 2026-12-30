<?php
/**
 * Durham Web Design: shared helpers for the AI features.
 *
 * Used by /ai/lead-draft.php, /ai/audit.php, /ai/proposal.php, /ai/record.php, /ai/tools.php
 * and /assistant/chat.php. Everything here is prefixed ai_ so it can sit beside
 * chat.php's own functions.
 *
 * Budget: every model call goes through ai_call_model(), which
 *   1. refuses when the feature's daily dollar cap, the feature's daily call cap
 *      or the site-wide monthly dollar cap would be passed, and
 *   2. records the real cost from the API's usage numbers afterwards.
 * The Claude Console spend limit ($100/month) stays the hard backstop.
 *
 * Env keys (in /etc/epic-ops.env, all optional except the API key):
 *   ANTHROPIC_API_KEY        shared key, already used by the chat assistant
 *   AI_MODEL                 default claude-haiku-5-5 (AI_MODEL_<FEATURE> per feature)
 *   AI_MONTHLY_CAP_USD       default 40   (all site AI features together, chat included)
 *   AI_DAILY_USD_<FEATURE>   per-feature daily dollar cap (defaults in AI_DEFAULTS)
 *   AI_DAILY_CALLS_<FEATURE> per-feature daily call cap
 *   AI_ENABLED_<FEATURE>     set to 0 to switch one feature off
 *   AI_TOOLS_PASSWORD        password for /ai/tools/ (tools stay off without it)
 *   AI_DATA_DIR              default /var/lib/dwd-ai, falls back to the temp dir
 */

declare(strict_types=1);

if (realpath(__FILE__) === realpath($_SERVER['SCRIPT_FILENAME'] ?? '')) {
    http_response_code(404);
    exit;
}

/** Feature defaults: daily dollar cap, daily call cap, max output tokens. */
const AI_DEFAULTS = [
    'chat'     => ['usd' => 1.00, 'calls' => 800, 'max_tokens' => 1500],
    'lead'     => ['usd' => 0.50, 'calls' => 40,  'max_tokens' => 3000],
    'audit'    => ['usd' => 1.00, 'calls' => 60,  'max_tokens' => 3500],
    'proposal' => ['usd' => 0.50, 'calls' => 30,  'max_tokens' => 3500],
];
const AI_MONTHLY_DEFAULT_USD = 40.0;

/** USD per million tokens [input, output]. Unknown models are priced high on purpose. */
const AI_PRICES = [
    'claude-haiku-5-5'  => [0.10, 0.50],
    'claude-sonnet-5-5' => [2.00, 10.00],
    'claude-opus-5-5'   => [4.00, 20.00],
];
const AI_PRICE_UNKNOWN = [10.00, 50.00];

function ai_env(): array {
    static $env = null;
    if ($env !== null) return $env;
    $file = getenv('ASSISTANT_ENV_FILE') ?: '/etc/epic-ops.env';
    $env = [];
    if (is_readable($file)) {
        foreach (file($file, FILE_IGNORE_NEW_LINES | FILE_SKIP_EMPTY_LINES) ?: [] as $line) {
            $line = trim($line);
            if ($line === '' || $line[0] === '#' || !str_contains($line, '=')) continue;
            [$k, $v] = explode('=', $line, 2);
            $v = trim($v);
            if (strlen($v) >= 2 && ($v[0] === '"' || $v[0] === "'") && $v[strlen($v) - 1] === $v[0]) {
                $v = substr($v, 1, -1);
            }
            $env[trim($k)] = $v;
        }
    }
    return $env;
}

function ai_out(int $code, array $payload): never {
    http_response_code($code);
    header('Content-Type: application/json; charset=utf-8');
    header('Cache-Control: no-store');
    header('X-Content-Type-Options: nosniff');
    echo json_encode($payload, JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE);
    exit;
}

function ai_enabled(string $feature): bool {
    $env = ai_env();
    return ($env['ANTHROPIC_API_KEY'] ?? '') !== ''
        && ($env['AI_ENABLED_' . strtoupper($feature)] ?? '1') !== '0';
}

function ai_model(string $feature): string {
    $env = ai_env();
    return $env['AI_MODEL_' . strtoupper($feature)] ?? $env['AI_MODEL'] ?? 'claude-haiku-5-5';
}

/** Only this site's own pages may call the public endpoints. */
function ai_require_origin(): void {
    $env = ai_env();
    $allowed = array_filter(array_map('trim', explode(',', $env['ASSISTANT_ALLOWED_ORIGINS']
        ?? 'https://durhamweb.design,https://www.durhamweb.design')));
    $origin = $_SERVER['HTTP_ORIGIN'] ?? '';
    if ($origin === '' || !in_array($origin, $allowed, true)) ai_out(403, ['error' => 'forbidden']);
}

function ai_read_json(int $maxBytes = 20000): array {
    $raw = file_get_contents('php://input', false, null, 0, $maxBytes + 1);
    if ($raw === false || strlen($raw) > $maxBytes) ai_out(413, ['error' => 'too_large']);
    $in = json_decode($raw, true);
    if (!is_array($in)) ai_out(400, ['error' => 'bad_request']);
    return $in;
}

/** One line of plain text, control characters removed, cut to $max characters. */
function ai_clean(mixed $v, int $max): string {
    if (!is_string($v)) return '';
    $v = preg_replace('/[\x00-\x08\x0B-\x1F\x7F]+/u', ' ', $v) ?? '';
    return trim(mb_substr($v, 0, $max));
}

// ---------- Storage ----------

/** Private data folder, outside the web root. */
function ai_data_dir(string $sub = ''): string {
    static $base = null;
    if ($base === null) {
        $want = ai_env()['AI_DATA_DIR'] ?? '/var/lib/dwd-ai';
        if (!is_dir($want)) @mkdir($want, 0700, true);
        $base = (is_dir($want) && is_writable($want)) ? $want : sys_get_temp_dir() . '/dwd-ai';
        if (!is_dir($base)) @mkdir($base, 0700, true);
    }
    $dir = $sub === '' ? $base : $base . '/' . $sub;
    if (!is_dir($dir)) @mkdir($dir, 0700, true);
    return $dir;
}

/** Read-modify-write a JSON file under an exclusive lock. */
function ai_locked_json(string $path, callable $fn): mixed {
    $fh = @fopen($path, 'c+');
    if (!$fh) return $fn(null);
    flock($fh, LOCK_EX);
    $data = json_decode(stream_get_contents($fh) ?: 'null', true);
    [$new, $ret] = $fn(is_array($data) ? $data : []);
    if ($new !== null) {
        ftruncate($fh, 0); rewind($fh);
        fwrite($fh, json_encode($new, JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE | JSON_PRETTY_PRINT));
    }
    flock($fh, LOCK_UN); fclose($fh);
    return $ret;
}

function ai_write_json(string $path, array $data): bool {
    $tmp = $path . '.tmp' . bin2hex(random_bytes(4));
    if (@file_put_contents($tmp, json_encode($data, JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE | JSON_PRETTY_PRINT)) === false) return false;
    @chmod($tmp, 0600);
    return @rename($tmp, $path);
}

/** Where each kind of record is kept: [folder, id prefix]. */
const AI_RECORD_TYPES = ['lead' => ['leads', 'L-'], 'ticket' => ['tickets', 'T-'], 'accept' => ['accepts', 'A-']];

/**
 * Saves one enquiry, support request or proposal acceptance. Returns its id, or null.
 * These are business records: they are kept until Dane removes them.
 */
function ai_record_save(string $type, array $data): ?string {
    if (!isset(AI_RECORD_TYPES[$type])) return null;
    [$folder, $prefix] = AI_RECORD_TYPES[$type];
    $id = ai_new_id($prefix, 8);
    $ok = ai_write_json(ai_data_dir($folder) . '/' . $id . '.json', [
        'id' => $id, 'at' => time(), 'type' => $type, 'status' => 'new', 'data' => $data,
    ]);
    return $ok ? $id : null;
}

function ai_read_file_json(string $path): ?array {
    if (!is_file($path)) return null;
    $d = json_decode((string)@file_get_contents($path), true);
    return is_array($d) ? $d : null;
}

/** Deletes files in a folder older than $days. Runs on roughly 1 request in 20. */
function ai_purge_old(string $dir, int $days): void {
    if (random_int(1, 20) !== 1) return;
    foreach (glob($dir . '/*.json') ?: [] as $f) {
        if (filemtime($f) < time() - $days * 86400) @unlink($f);
    }
}

// ---------- Rate limits (counts only) ----------

function ai_ip_key(): string {
    $ip = $_SERVER['REMOTE_ADDR'] ?? 'unknown';
    $secret = ai_env()['ANTHROPIC_API_KEY'] ?? 'dwd';
    return substr(hash_hmac('sha256', $ip . '|' . gmdate('Ymd'), $secret), 0, 24);
}

/** Adds one hit and returns false when the limit is already reached. */
function ai_allow_hit(string $name, int $limit, int $windowSeconds): bool {
    $path = ai_data_dir('limits') . '/' . preg_replace('/[^a-z0-9_-]/i', '_', $name) . '.json';
    return (bool)ai_locked_json($path, function (?array $hits) use ($limit, $windowSeconds) {
        if ($hits === null) return [null, true];
        $now  = time();
        $hits = array_values(array_filter($hits, fn($t) => is_int($t) && $t > $now - $windowSeconds));
        $ok   = count($hits) < $limit;
        if ($ok) $hits[] = $now;
        return [$hits, $ok];
    });
}

// ---------- Spend ledger ----------

function ai_feature_limits(string $feature): array {
    $env = ai_env();
    $d = AI_DEFAULTS[$feature] ?? ['usd' => 0.25, 'calls' => 20, 'max_tokens' => 2000];
    $F = strtoupper($feature);
    return [
        'usd'        => max(0.0, (float)($env['AI_DAILY_USD_' . $F] ?? $d['usd'])),
        'calls'      => max(0, (int)($env['AI_DAILY_CALLS_' . $F] ?? $d['calls'])),
        'max_tokens' => $d['max_tokens'],
        'monthly'    => max(0.0, (float)($env['AI_MONTHLY_CAP_USD'] ?? AI_MONTHLY_DEFAULT_USD)),
    ];
}

function ai_price(string $model): array {
    return AI_PRICES[$model] ?? AI_PRICE_UNKNOWN;
}

function ai_ledger_path(): string {
    return ai_data_dir() . '/spend-' . gmdate('Ym') . '.json';
}

/**
 * Reserves room for one call of at most $estimateUsd. Returns null when allowed,
 * or the name of the limit that would be passed.
 */
function ai_budget_check(string $feature, float $estimateUsd): ?string {
    $lim = ai_feature_limits($feature);
    $day = gmdate('Ymd');
    $led = ai_read_file_json(ai_ledger_path()) ?? [];
    $monthUsd = (float)($led['month_usd'] ?? 0);
    $f = $led['days'][$day][$feature] ?? ['usd' => 0, 'calls' => 0];
    if ($monthUsd + $estimateUsd > $lim['monthly']) return 'monthly_cap';
    if ((float)$f['usd'] + $estimateUsd > $lim['usd']) return 'daily_cap';
    if ((int)$f['calls'] >= $lim['calls']) return 'daily_calls';
    return null;
}

/** Records the real cost of a call from the API's usage block. Returns the cost in USD. */
function ai_record_usage(string $feature, string $model, array $usage): float {
    [$pin, $pout] = ai_price($model);
    $in  = (int)($usage['input_tokens'] ?? 0)
         + (int)($usage['cache_creation_input_tokens'] ?? 0) * 1.25
         + (int)($usage['cache_read_input_tokens'] ?? 0) * 0.1;
    $out = (int)($usage['output_tokens'] ?? 0);
    $usd = ($in * $pin + $out * $pout) / 1_000_000;
    $day = gmdate('Ymd');
    ai_locked_json(ai_ledger_path(), function (?array $led) use ($feature, $day, $usd) {
        if ($led === null) return [null, null];
        $led['month_usd'] = round((float)($led['month_usd'] ?? 0) + $usd, 6);
        $f = $led['days'][$day][$feature] ?? ['usd' => 0, 'calls' => 0];
        $f['usd'] = round((float)$f['usd'] + $usd, 6);
        $f['calls'] = (int)$f['calls'] + 1;
        $led['days'][$day][$feature] = $f;
        return [$led, null];
    });
    return $usd;
}

/** Today's and this month's spend, for the tools page. */
function ai_spend_summary(): array {
    $led = ai_read_file_json(ai_ledger_path()) ?? [];
    $today = $led['days'][gmdate('Ymd')] ?? [];
    $features = [];
    foreach (array_keys(AI_DEFAULTS) as $f) {
        $lim = ai_feature_limits($f);
        $features[$f] = [
            'today_usd'   => round((float)($today[$f]['usd'] ?? 0), 4),
            'today_calls' => (int)($today[$f]['calls'] ?? 0),
            'cap_usd'     => $lim['usd'],
            'cap_calls'   => $lim['calls'],
            'enabled'     => ai_enabled($f),
        ];
    }
    return [
        'month_usd'     => round((float)($led['month_usd'] ?? 0), 4),
        'month_cap_usd' => ai_feature_limits('chat')['monthly'],
        'features'      => $features,
        'model'         => ai_model('audit'),
    ];
}

// ---------- Model call ----------

function ai_post_json(string $url, array $headers, array $body, int $timeout): array {
    $ch = curl_init($url);
    curl_setopt_array($ch, [
        CURLOPT_POST           => true,
        CURLOPT_RETURNTRANSFER => true,
        CURLOPT_HTTPHEADER     => array_merge(['Content-Type: application/json'], $headers),
        CURLOPT_POSTFIELDS     => json_encode($body, JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE),
        CURLOPT_CONNECTTIMEOUT => 5,
        CURLOPT_TIMEOUT        => $timeout,
    ]);
    $res  = curl_exec($ch);
    $code = (int)curl_getinfo($ch, CURLINFO_RESPONSE_CODE);
    curl_close($ch);
    $json = is_string($res) ? json_decode($res, true) : null;
    return [$code, is_array($json) ? $json : null];
}

/**
 * Asks the model for JSON that matches $schema (structured outputs).
 * Returns ['ok' => true, 'data' => array, 'usd' => float]
 *      or ['ok' => false, 'error' => 'daily_cap'|'monthly_cap'|'daily_calls'|'model_error'|'offline'].
 */
function ai_call_model(string $feature, string $system, string $user, array $schema): array {
    if (!ai_enabled($feature)) return ['ok' => false, 'error' => 'offline'];
    $env   = ai_env();
    $model = ai_model($feature);
    $lim   = ai_feature_limits($feature);
    [$pin, $pout] = ai_price($model);
    // Worst case: about one token per 3 characters in, every output token used.
    $estimate = ((strlen($system) + strlen($user)) / 3 * $pin + $lim['max_tokens'] * $pout) / 1_000_000;
    $blocked = ai_budget_check($feature, $estimate);
    if ($blocked !== null) {
        error_log("dwd-ai: $feature refused, $blocked");
        return ['ok' => false, 'error' => $blocked];
    }

    [$code, $json] = ai_post_json(
        $env['ASSISTANT_API_URL'] ?? 'https://api.anthropic.com/v1/messages',
        ['x-api-key: ' . $env['ANTHROPIC_API_KEY'], 'anthropic-version: ' . ($env['ANTHROPIC_VERSION'] ?? '2023-06-01')],
        [
            'model'         => $model,
            'max_tokens'    => $lim['max_tokens'],
            'system'        => $system,
            'messages'      => [['role' => 'user', 'content' => $user]],
            'output_config' => ['effort' => 'low', 'format' => ['type' => 'json_schema', 'schema' => $schema]],
        ],
        60
    );
    if (is_array($json['usage'] ?? null)) {
        $usd = ai_record_usage($feature, $model, $json['usage']);
    } else {
        $usd = 0.0;
    }
    if ($code !== 200 || !is_array($json['content'] ?? null)) {
        error_log('dwd-ai: ' . $feature . ' model call failed, HTTP ' . $code . ' ' . ($json['error']['type'] ?? ''));
        return ['ok' => false, 'error' => 'model_error'];
    }
    if (($json['stop_reason'] ?? '') !== 'end_turn') {
        error_log('dwd-ai: ' . $feature . ' stopped early: ' . ($json['stop_reason'] ?? '?'));
        return ['ok' => false, 'error' => 'model_error'];
    }
    $text = '';
    foreach ($json['content'] as $block) {
        if (($block['type'] ?? '') === 'text' && is_string($block['text'] ?? null)) $text .= $block['text'];
    }
    $data = json_decode($text, true);
    if (!is_array($data)) return ['ok' => false, 'error' => 'model_error'];
    return ['ok' => true, 'data' => $data, 'usd' => $usd, 'model' => $model];
}

// ---------- Tools page sign-in ----------

function ai_tools_secret(): string {
    $pw = ai_env()['AI_TOOLS_PASSWORD'] ?? '';
    return $pw === '' ? '' : hash('sha256', 'dwd-ai-tools|' . $pw);
}

function ai_tools_signed_in(): bool {
    $secret = ai_tools_secret();
    $cookie = $_COOKIE['dwd_ai'] ?? '';
    if ($secret === '' || !is_string($cookie) || !str_contains($cookie, '.')) return false;
    [$exp, $sig] = explode('.', $cookie, 2);
    return ctype_digit($exp) && (int)$exp > time()
        && hash_equals(hash_hmac('sha256', $exp, $secret), $sig);
}

function ai_tools_sign_in(string $password): bool {
    $want = ai_env()['AI_TOOLS_PASSWORD'] ?? '';
    if ($want === '' || !hash_equals($want, $password)) return false;
    $exp = (string)(time() + 14 * 86400);
    setcookie('dwd_ai', $exp . '.' . hash_hmac('sha256', $exp, ai_tools_secret()), [
        'expires' => (int)$exp, 'path' => '/ai/', 'secure' => true, 'httponly' => true, 'samesite' => 'Strict',
    ]);
    return true;
}

function ai_tools_sign_out(): void {
    setcookie('dwd_ai', '', ['expires' => 1, 'path' => '/ai/', 'secure' => true, 'httponly' => true, 'samesite' => 'Strict']);
}

/** Tools requests must come from this site's own pages and carry the sign-in cookie. */
function ai_require_tools(): void {
    ai_require_origin();
    if (ai_tools_secret() === '') ai_out(503, ['error' => 'tools_off']);
    if (!ai_tools_signed_in()) ai_out(401, ['error' => 'sign_in']);
}

function ai_new_id(string $prefix, int $len = 10): string {
    $alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    $s = '';
    for ($i = 0; $i < $len; $i++) $s .= $alphabet[random_int(0, strlen($alphabet) - 1)];
    return $prefix . $s;
}

/** The business facts every feature shares. Keep in step with the home page and chat.php. */
const AI_BUSINESS_FACTS = <<<'FACTS'
Durham Web Design is a one-person web design business in Durham Region, Ontario, run by Dane Watts.
- Custom hand-coded websites for small businesses (no WordPress or page builders by default), redesigns and speed fixes, quote forms, online booking and card payments through Stripe, hosting and ongoing care.
- Area: Oshawa, Whitby, Ajax, Pickering, Bowmanville, Courtice, Brooklin and the rest of Durham Region.
- Packages, in Canadian dollars, no HST (the business is not HST-registered, never add tax):
  - Local Starter: $1,499.99 setup + $49.99/month care. Up to 5 custom pages, mobile-first, on-page SEO basics, hosting, SSL, security updates, nightly backups.
  - Growth Business: $2,899.99 setup + $129.99/month care. Up to 10 pages, quote and lead forms, speed tuning, 1 hour of updates each month, priority support.
  - Custom Build: from $4,999.99 setup + from $249.99/month care. Online stores, member portals, booking systems and other custom features.
  - Martial arts gym website: $2,000 to build + $129.99/month, for the first three gyms only. Website designed and built by Dane, hosting, SSL, security updates, nightly backups, 1 hour of updates each month. Details: https://durhamweb.design/martial-arts/
  - AI website assistant add-on: from $749.99 setup + from $79.99/month, on top of a website build and care plan.
- Payment: 50% deposit to start, the rest at launch. Care plan starts when the site goes live.
- Timeline: most small business sites take a few weeks from deposit to launch; custom builds take longer.
- Process: free consult, design, build and review on a private preview link, launch and care.
- Recent work: the General Motors Salaried Retirees Association site (gmsalariedretirees.com).
- Book a call: https://calendar.app.google/nbZSc4PuUv6BXNGJ7 . Free website check: https://durhamweb.design/audit/
FACTS;
