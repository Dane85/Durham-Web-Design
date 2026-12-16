<?php
/**
 * Durham Web Design: service status board for Dane's tools page (/ai/tools/#status).
 *
 * Moved here from Epic OS's Monitoring Bay (Epic OS 2.19.0) when Epic OS was retired
 * on 2026-12-16. The server reads each official status page (or, where a company has
 * none, the StatusGator outage tracker) and keeps the result for 5 minutes in one cache
 * file, so opening the tab never makes the browser scrape anything and the outside
 * sites see at most one visit per service every 5 minutes. No AI is used.
 * To add a service: add one entry to dwdStatusCatalog().
 *
 * Used by tools.php: {"action":"status_board","refresh":bool}. Needs lib.php (ai_data_dir).
 */

const DWD_STATUS_TTL = 300;       // seconds a reading is reused
const DWD_STATUS_MIN_REFRESH = 60; // "Check now" can't re-read more often than this
const DWD_STATUS_UA = 'Mozilla/5.0 (compatible; DWD-StatusBoard/1.0; +https://durhamweb.design)';

function dwdStatusGroups() {
    return [
        ['id' => 'home', 'label' => 'Home & phone'],
        ['id' => 'ai', 'label' => 'AI'],
        ['id' => 'google', 'label' => 'Google'],
        ['id' => 'work', 'label' => 'Work tools'],
        ['id' => 'money', 'label' => 'Banks & money'],
        ['id' => 'sites', 'label' => 'Your sites'],
    ];
}

function dwdStatusCatalog() {
    return [
        ['id' => 'bell', 'group' => 'home', 'name' => 'Bell', 'what' => 'Home internet, TV and phone',
            'kind' => 'statusgator', 'slug' => 'bell-canada',
            'link' => 'https://support.bell.ca/outage-check', 'link_label' => 'Bell outage check (sign in)'],

        ['id' => 'anthropic', 'group' => 'ai', 'name' => 'Claude (Anthropic)', 'what' => 'claude.ai, Claude Code, and the API key this site and the AI team use',
            'kind' => 'statuspage', 'base' => 'https://status.claude.com'],

        ['id' => 'gmail', 'group' => 'google', 'name' => 'Gmail', 'what' => 'Both inboxes, and the briefs that read them',
            'kind' => 'google', 'products' => ['Gmail']],
        ['id' => 'gcal', 'group' => 'google', 'name' => 'Calendar & Tasks', 'what' => 'Your schedule and to-do list',
            'kind' => 'google', 'products' => ['Google Calendar', 'Google Tasks']],
        ['id' => 'gdrive', 'group' => 'google', 'name' => 'Drive & Docs', 'what' => 'Drive, Docs and Sheets (finance snapshot sheet)',
            'kind' => 'google', 'products' => ['Google Drive', 'Google Docs', 'Google Sheets', 'Google Slides']],

        ['id' => 'notion', 'group' => 'work', 'name' => 'Notion', 'what' => 'My Life and My Business dashboards',
            'kind' => 'statuspage', 'base' => 'https://www.notion-status.com'],
        ['id' => 'github', 'group' => 'work', 'name' => 'GitHub', 'what' => 'Site code and deploys',
            'kind' => 'statuspage', 'base' => 'https://www.githubstatus.com'],
        ['id' => 'zapier', 'group' => 'work', 'name' => 'Zapier', 'what' => 'Email sending and automations',
            'kind' => 'statuspage', 'base' => 'https://status.zapier.com'],
        ['id' => 'godaddy', 'group' => 'work', 'name' => 'GoDaddy', 'what' => 'Your domains and DNS',
            'kind' => 'statuspage', 'base' => 'https://status.godaddy.com'],
        ['id' => 'stripe', 'group' => 'work', 'name' => 'Stripe', 'what' => 'Client retainers and invoices',
            'kind' => 'statusgator', 'slug' => 'stripe', 'link' => 'https://status.stripe.com', 'link_label' => 'Stripe status'],

        ['id' => 'scotiabank', 'group' => 'money', 'name' => 'Scotiabank', 'what' => 'Chequing and savings',
            'kind' => 'statusgator', 'slug' => 'scotiabank'],
        ['id' => 'wealthsimple', 'group' => 'money', 'name' => 'Wealthsimple', 'what' => 'TFSA, stocks and crypto',
            'kind' => 'statuspage', 'base' => 'https://status.wealthsimple.com'],
        ['id' => 'capital_one', 'group' => 'money', 'name' => 'Capital One', 'what' => 'Credit card (tracker mostly hears from U.S. users)',
            'kind' => 'statusgator', 'slug' => 'capital-one'],
        ['id' => 'koho', 'group' => 'money', 'name' => 'KOHO', 'what' => 'KOHO account',
            'kind' => 'link', 'link' => 'https://status.koho.ca', 'link_label' => 'KOHO status page'],
        ['id' => 'neo', 'group' => 'money', 'name' => 'Neo', 'what' => 'Neo card',
            'kind' => 'link', 'link' => 'https://downdetector.ca/status/neo-financial/', 'link_label' => 'Downdetector'],

        ['id' => 'site_dwd', 'group' => 'sites', 'name' => 'durhamweb.design', 'what' => 'Durham Web Design site and lead form',
            'kind' => 'http', 'url' => 'https://durhamweb.design/'],
        ['id' => 'site_danewatts', 'group' => 'sites', 'name' => 'danewatts.com', 'what' => 'Your personal site',
            'kind' => 'http', 'url' => 'https://danewatts.com/'],
        ['id' => 'site_gmsra', 'group' => 'sites', 'name' => 'gmsalariedretirees.com', 'what' => 'GMSRA client site',
            'kind' => 'http', 'url' => 'https://gmsalariedretirees.com/'],
        ['id' => 'site_sarah', 'group' => 'sites', 'name' => 'sarah.durhamweb.design', 'what' => "Sarah's pages (Sarah.OS)",
            'kind' => 'http', 'url' => 'https://sarah.durhamweb.design/'],
    ];
}

function dwdStatusSourceUrl($svc) {
    switch ($svc['kind']) {
        case 'statuspage': return rtrim($svc['base'], '/') . '/api/v2/summary.json';
        case 'google': return 'https://www.google.com/appsstatus/dashboard/incidents.json';
        case 'statusgator': return 'https://statusgator.com/services/' . rawurlencode($svc['slug']);
        case 'http': return $svc['url'];
        default: return null;
    }
}

function dwdStatusFetchAll(array $urls) {
    $out = [];
    if (!$urls) return $out;
    $mh = curl_multi_init();
    $handles = [];
    foreach (array_unique($urls) as $url) {
        $ch = curl_init($url);
        curl_setopt_array($ch, [
            CURLOPT_RETURNTRANSFER => true,
            CURLOPT_FOLLOWLOCATION => true,
            CURLOPT_MAXREDIRS => 4,
            CURLOPT_CONNECTTIMEOUT => 5,
            CURLOPT_TIMEOUT => 9,
            CURLOPT_USERAGENT => DWD_STATUS_UA,
            CURLOPT_ENCODING => '',
            CURLOPT_HTTPHEADER => ['Accept: application/json, text/html;q=0.9, */*;q=0.5'],
        ]);
        curl_multi_add_handle($mh, $ch);
        $handles[$url] = $ch;
    }
    do {
        $status = curl_multi_exec($mh, $running);
        if ($running) curl_multi_select($mh, 1.0);
    } while ($running && $status === CURLM_OK);
    foreach ($handles as $url => $ch) {
        $out[$url] = [
            'code' => (int) curl_getinfo($ch, CURLINFO_HTTP_CODE),
            'body' => (string) curl_multi_getcontent($ch),
            'ms' => (int) round(curl_getinfo($ch, CURLINFO_TOTAL_TIME) * 1000),
            'error' => curl_error($ch),
        ];
        curl_multi_remove_handle($mh, $ch);
        curl_close($ch);
    }
    curl_multi_close($mh);
    return $out;
}

function dwdStatusClip($text, $max = 220) {
    $text = trim(preg_replace('/\s+/', ' ', strip_tags((string) $text)));
    $text = preg_replace('/\*\*([^*]+)\*\*/', '$1', $text);
    return mb_strlen($text) > $max ? rtrim(mb_substr($text, 0, $max - 1)) . '…' : $text;
}

function dwdStatusCrowdReports($html) {
    $i = stripos($html, 'Recent community and social reports');
    if ($i === false) return null;
    $chunk = substr($html, $i, 80000);
    preg_match_all('#<span>([^<]{2,60})</span>\s*</p>\s*<p[^>]*>\s*&quot;(.{1,400}?)&quot;\s*</p>\s*<p[^>]*>\s*<time datetime="([0-9TZ:+-]{10,30})"#s', $chunk, $all, PREG_SET_ORDER);
    $now = time();
    $rows = [];
    foreach (array_slice($all, 0, 30) as $r) {
        $ts = strtotime($r[3]);
        if (!$ts) continue;
        $rows[] = [
            'place' => html_entity_decode(trim($r[1]), ENT_QUOTES | ENT_HTML5, 'UTF-8'),
            'text' => dwdStatusClip(html_entity_decode($r[2], ENT_QUOTES | ENT_HTML5, 'UTF-8'), 120),
            'at' => gmdate('c', $ts),
            'ts' => $ts,
        ];
    }
    $isOn = fn($r) => stripos($r['place'], 'Ontario') === 0;
    $ontario = array_values(array_filter($rows, $isOn));
    $others = array_values(array_filter($rows, fn($r) => !$isOn($r)));
    $strip = fn($r) => ['place' => $r['place'], 'text' => $r['text'], 'at' => $r['at']];
    return [
        // Ontario first (you're in Oshawa), then the rest; each list newest first
        'recent' => array_map($strip, array_slice(array_merge($ontario, $others), 0, 4)),
        'count' => count($rows),
        'last_hour' => count(array_filter($rows, fn($r) => $now - $r['ts'] <= 3600)),
        'ontario' => count($ontario),
    ];
}

function dwdStatusRead($svc, $res) {
    $card = [
        'state' => 'unknown',
        'label' => 'Couldn’t check',
        'detail' => '',
        'incidents' => [],
        'source' => '',
        'link' => $svc['link'] ?? null,
        'link_label' => $svc['link_label'] ?? null,
    ];

    if ($svc['kind'] === 'link') {
        $card['state'] = 'none';
        $card['label'] = 'No live feed';
        $card['detail'] = 'This company publishes no status feed the board can read. Tap the link to check.';
        $card['source'] = 'Link only';
        return $card;
    }

    $failed = !$res || $res['code'] === 0 || $res['code'] >= 400 || $res['body'] === '';
    $why = !$res ? 'no reply' : ($res['code'] === 0 ? ($res['error'] ?: 'no reply') : 'HTTP ' . $res['code']);

    switch ($svc['kind']) {
        case 'statuspage': {
            $card['source'] = 'Official status page';
            $card['link'] = $card['link'] ?: $svc['base'];
            $card['link_label'] = $card['link_label'] ?: 'Status page';
            $j = $failed ? null : json_decode($res['body'], true);
            if (!is_array($j) || !isset($j['status']['indicator'])) {
                $card['detail'] = "The status page didn’t answer ({$why}).";
                return $card;
            }
            $ind = $j['status']['indicator'];
            $map = ['none' => 'ok', 'minor' => 'minor', 'major' => 'major', 'critical' => 'major', 'maintenance' => 'maintenance'];
            $card['state'] = $map[$ind] ?? 'unknown';
            foreach (($j['incidents'] ?? []) as $inc) {
                if (!is_array($inc) || empty($inc['name'])) continue;
                if (in_array($inc['status'] ?? '', ['resolved', 'postmortem'], true)) continue;
                $upd = $inc['incident_updates'][0] ?? [];
                $card['incidents'][] = [
                    'title' => dwdStatusClip($inc['name'] ?? 'Incident', 140),
                    'status' => $inc['status'] ?? '',
                    'impact' => $inc['impact'] ?? '',
                    'note' => dwdStatusClip($upd['body'] ?? ''),
                    'updated' => $upd['updated_at'] ?? ($inc['updated_at'] ?? null),
                    'url' => $inc['shortlink'] ?? null,
                ];
            }
            foreach (($j['scheduled_maintenances'] ?? []) as $m) {
                if (!is_array($m) || ($m['status'] ?? '') !== 'in_progress') continue;
                if ($card['state'] === 'ok') $card['state'] = 'maintenance';
                $card['incidents'][] = [
                    'title' => dwdStatusClip($m['name'] ?? 'Maintenance', 140),
                    'status' => 'maintenance',
                    'impact' => $m['impact'] ?? 'maintenance',
                    'note' => dwdStatusClip($m['incident_updates'][0]['body'] ?? ''),
                    'updated' => $m['updated_at'] ?? null,
                    'url' => $m['shortlink'] ?? null,
                ];
            }
            $broken = [];
            foreach (($j['components'] ?? []) as $c) {
                if (!empty($c['group'])) continue; // group headers repeat their children
                if (($c['status'] ?? 'operational') !== 'operational') $broken[] = $c['name'];
            }
            if ($card['state'] === 'ok' && $broken) $card['state'] = 'minor';
            $card['label'] = [
                'ok' => 'All good', 'minor' => 'Having issues', 'major' => 'Major outage',
                'maintenance' => 'Maintenance', 'unknown' => 'Couldn’t check'
            ][$card['state']];
            $desc = $j['status']['description'] ?? '';
            $card['detail'] = $broken
                ? 'Affected: ' . implode(', ', array_slice($broken, 0, 5)) . (count($broken) > 5 ? ' and ' . (count($broken) - 5) . ' more' : '') . '.'
                : ($desc ?: 'All systems operational.');
            return $card;
        }

        case 'google': {
            $card['source'] = 'Google Workspace status';
            $card['link'] = 'https://www.google.com/appsstatus/dashboard/';
            $card['link_label'] = 'Google status dashboard';
            $j = $failed ? null : json_decode($res['body'], true);
            if (!is_array($j)) {
                $card['detail'] = "Google’s dashboard didn’t answer ({$why}).";
                return $card;
            }
            $wanted = array_map('strtolower', $svc['products']);
            $worst = 'ok';
            $rank = ['ok' => 0, 'minor' => 1, 'major' => 2];
            foreach ($j as $inc) {
                if (!empty($inc['end'])) continue; // finished
                $hit = [];
                foreach (($inc['affected_products'] ?? []) as $p) {
                    if (in_array(strtolower($p['title'] ?? ''), $wanted, true)) $hit[] = $p['title'];
                }
                if (!$hit) continue;
                // SERVICE_OUTAGE = red, SERVICE_DISRUPTION = amber, SERVICE_INFORMATION = notice
                $impact = $inc['status_impact'] ?? '';
                $s = $impact === 'SERVICE_OUTAGE' ? 'major' : 'minor';
                if ($rank[$s] > $rank[$worst]) $worst = $s;
                $text = $inc['most_recent_update']['text'] ?? ($inc['external_desc'] ?? '');
                $title = preg_match('/\*\*Title\*\*\s*\n?(.+)/', $text, $m) ? $m[1] : ($inc['external_desc'] ?? 'Incident');
                $card['incidents'][] = [
                    'title' => dwdStatusClip($title, 140),
                    'status' => strtolower(str_replace('SERVICE_', '', $impact)),
                    'impact' => implode(', ', $hit),
                    'note' => '',
                    'updated' => $inc['modified'] ?? null,
                    'url' => !empty($inc['uri']) ? 'https://www.google.com/appsstatus/dashboard/' . ltrim($inc['uri'], '/') : null,
                ];
            }
            $card['state'] = $worst;
            $card['label'] = ['ok' => 'All good', 'minor' => 'Having issues', 'major' => 'Outage'][$worst];
            $card['detail'] = $card['incidents']
                ? count($card['incidents']) . ' open incident' . (count($card['incidents']) === 1 ? '' : 's') . ' for ' . implode(', ', $svc['products']) . '.'
                : 'No open incidents for ' . implode(', ', $svc['products']) . '.';
            return $card;
        }

        case 'statusgator': {
            $card['source'] = 'StatusGator outage tracker';
            $page = 'https://statusgator.com/services/' . rawurlencode($svc['slug']);
            $card['tracker'] = $page;
            if (!$card['link']) {
                $card['link'] = $page;
                $card['link_label'] = 'StatusGator';
            }
            if ($failed || !preg_match('/service is currently (up|warn|down|maintenance)\b/i', $res['body'], $m)) {
                $card['detail'] = $failed ? "The outage tracker didn’t answer ({$why})." : 'The outage tracker page changed, so the board couldn’t read it.';
                return $card;
            }
            $map = [
                'up' => ['ok', 'All good', 'No problems reported right now.'],
                'warn' => ['minor', 'Having issues', 'Problems are being reported right now. It may not reach your area.'],
                'down' => ['major', 'Major outage', 'A major outage is being reported right now.'],
                'maintenance' => ['maintenance', 'Maintenance', 'Planned maintenance is under way.'],
            ];
            [$card['state'], $card['label'], $card['detail']] = $map[strtolower($m[1])];
            $card['reports'] = dwdStatusCrowdReports($res['body']);
            return $card;
        }

        case 'http': {
            $card['source'] = 'The server loads the site';
            $card['link'] = $svc['url'];
            $card['link_label'] = 'Open site';
            $card['ms'] = $res['ms'] ?? null;
            if (!$res || $res['code'] === 0) {
                $card['state'] = 'major';
                $card['label'] = 'Down';
                $card['detail'] = 'No answer' . (!empty($res['error']) ? ': ' . dwdStatusClip($res['error'], 120) : '') . '.';
            } elseif ($res['code'] >= 500) {
                $card['state'] = 'major';
                $card['label'] = 'Down';
                $card['detail'] = "The site answered with an error (HTTP {$res['code']}).";
            } elseif ($res['code'] >= 400) {
                $card['state'] = 'minor';
                $card['label'] = 'Problem';
                $card['detail'] = "The home page answered HTTP {$res['code']}.";
            } elseif ($res['ms'] > 4000) {
                $card['state'] = 'minor';
                $card['label'] = 'Slow';
                $card['detail'] = 'Loaded, but took ' . round($res['ms'] / 1000, 1) . ' s.';
            } else {
                $card['state'] = 'ok';
                $card['label'] = 'Up';
                $card['detail'] = "Loaded in {$res['ms']} ms.";
            }
            return $card;
        }
    }
    return $card;
}

function dwdStatusCacheFile() {
    return ai_data_dir() . '/status-board.json';
}

function dwdStatusBuild($previous = null, $fetcher = 'dwdStatusFetchAll') {
    $catalog = dwdStatusCatalog();
    $urls = [];
    foreach ($catalog as $svc) {
        $u = dwdStatusSourceUrl($svc);
        if ($u) $urls[] = $u;
    }
    $replies = $fetcher($urls);
    $prevById = [];
    foreach (($previous['services'] ?? []) as $p) $prevById[$p['id']] = $p;

    $now = gmdate('c');
    $services = [];
    $summary = ['ok' => 0, 'minor' => 0, 'major' => 0, 'maintenance' => 0, 'unknown' => 0, 'none' => 0];
    foreach ($catalog as $svc) {
        $url = dwdStatusSourceUrl($svc);
        $card = dwdStatusRead($svc, $url ? ($replies[$url] ?? null) : null);
        // "since": when this service last changed state (kept across readings)
        $prev = $prevById[$svc['id']] ?? null;
        $since = ($prev && ($prev['state'] ?? '') === $card['state'] && !empty($prev['since'])) ? $prev['since'] : $now;
        $summary[$card['state']]++;
        $services[] = array_merge([
            'id' => $svc['id'],
            'group' => $svc['group'],
            'name' => $svc['name'],
            'what' => $svc['what'],
            'kind' => $svc['kind'],
        ], $card, ['since' => $since]);
    }
    return [
        'success' => true,
        'checked_at' => $now,
        'ttl_seconds' => DWD_STATUS_TTL,
        'summary' => $summary,
        'groups' => dwdStatusGroups(),
        'services' => $services,
    ];
}

function dwdStatus($forceRefresh = false) {
    $file = dwdStatusCacheFile();
    $cached = is_readable($file) ? json_decode((string) @file_get_contents($file), true) : null;
    $age = $cached ? time() - (int) @filemtime($file) : PHP_INT_MAX;
    $limit = $forceRefresh ? DWD_STATUS_MIN_REFRESH : DWD_STATUS_TTL;
    if ($cached && !empty($cached['services']) && $age < $limit) {
        $cached['cached'] = true;
        $cached['age_seconds'] = $age;
        return $cached;
    }
    // One reader at a time: a second request waits for the first and reuses its result.
    $lock = @fopen($file . '.lock', 'c');
    if ($lock) flock($lock, LOCK_EX);
    clearstatcache(true, $file);
    if (is_readable($file) && time() - (int) @filemtime($file) < $limit) {
        $fresh = json_decode((string) @file_get_contents($file), true);
        if ($fresh && !empty($fresh['services'])) {
            if ($lock) { flock($lock, LOCK_UN); fclose($lock); }
            $fresh['cached'] = true;
            $fresh['age_seconds'] = time() - (int) @filemtime($file);
            return $fresh;
        }
    }
    $board = dwdStatusBuild($cached);
    @file_put_contents($file . '.tmp', json_encode($board));
    @rename($file . '.tmp', $file);
    if ($lock) { flock($lock, LOCK_UN); fclose($lock); }
    $board['cached'] = false;
    $board['age_seconds'] = 0;
    return $board;
}

/** A small reading of this server: load, memory, disk and uptime (no shell commands). */
function dwdServerVitals(): array {
    $load = @sys_getloadavg() ?: [0, 0, 0];
    $cpus = 1;
    $info = @file_get_contents('/proc/cpuinfo');
    if ($info) $cpus = max(1, substr_count($info, "\nprocessor") + (str_starts_with($info, 'processor') ? 1 : 0));
    $mem = [];
    foreach (@file('/proc/meminfo') ?: [] as $line) {
        if (preg_match('/^(MemTotal|MemAvailable):\s+(\d+)/', $line, $m)) $mem[$m[1]] = (int)$m[2] * 1024;
    }
    $total = (float)@disk_total_space('/');
    $free = (float)@disk_free_space('/');
    $up = (float)explode(' ', (string)@file_get_contents('/proc/uptime'))[0];
    return [
        'load' => array_map(fn($x) => round((float)$x, 2), $load),
        'cpus' => $cpus,
        'mem_total' => $mem['MemTotal'] ?? null,
        'mem_used' => isset($mem['MemTotal'], $mem['MemAvailable']) ? $mem['MemTotal'] - $mem['MemAvailable'] : null,
        'disk_total' => $total ?: null,
        'disk_used' => $total ? $total - $free : null,
        'uptime_days' => $up ? round($up / 86400, 1) : null,
    ];
}
