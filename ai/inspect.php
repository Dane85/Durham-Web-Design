<?php
/**
 * Durham Web Design: fetch one public web page safely and pull out the facts
 * the audit and lead features need.
 *
 * Safety (the URL comes from the public):
 *  - http and https only, default ports only, no user:pass@, no bare IP addresses;
 *  - the host must resolve only to public IPv4 addresses, and curl is pinned to
 *    the address that was checked (no DNS rebinding);
 *  - redirects are followed by hand, at most 4, and every hop is checked again;
 *  - 10 second limit, 2 MB limit, HTML only.
 */

declare(strict_types=1);

if (realpath(__FILE__) === realpath($_SERVER['SCRIPT_FILENAME'] ?? '')) {
    http_response_code(404);
    exit;
}

const INSPECT_MAX_BYTES = 2_000_000;
const INSPECT_UA = 'Mozilla/5.0 (compatible; DurhamWebDesign-SiteCheck/1.0; +https://durhamweb.design/audit/)';

/** Normalises what a visitor typed into an https URL, or returns '' if it isn't usable. */
function inspect_normalize_url(string $raw): string {
    $raw = trim($raw);
    if ($raw === '' || strlen($raw) > 300) return '';
    if (!preg_match('#^https?://#i', $raw)) $raw = 'https://' . $raw;
    $p = parse_url($raw);
    if (!is_array($p) || empty($p['host'])) return '';
    $host = strtolower(rtrim($p['host'], '.'));
    if (isset($p['user']) || isset($p['pass']) || isset($p['port'])) return '';
    if (!preg_match('/^(?=.{4,253}$)([a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/', $host)) return '';
    $path = $p['path'] ?? '/';
    $query = isset($p['query']) ? '?' . $p['query'] : '';
    return strtolower($p['scheme']) . '://' . $host . ($path === '' ? '/' : $path) . $query;
}

/** Returns the address to connect to, '' if the name doesn't resolve, or null if any address is private. */
function inspect_public_ip(string $host): ?string {
    $ips = @gethostbynamel($host);
    if (!$ips) return '';
    foreach ($ips as $ip) {
        if (!filter_var($ip, FILTER_VALIDATE_IP, FILTER_FLAG_IPV4 | FILTER_FLAG_NO_PRIV_RANGE | FILTER_FLAG_NO_RES_RANGE)) return null;
        // Also refuse shared/carrier-grade NAT, benchmarking and multicast ranges.
        $n = ip2long($ip);
        foreach ([['100.64.0.0', 10], ['198.18.0.0', 15], ['224.0.0.0', 4], ['0.0.0.0', 8]] as [$net, $bits]) {
            $mask = -1 << (32 - $bits);
            if (($n & $mask) === (ip2long($net) & $mask)) return null;
        }
    }
    return $ips[0];
}

/**
 * Fetches a page. Returns ['ok' => true, 'url', 'status', 'html', 'bytes', 'ms', 'https', 'redirects']
 * or ['ok' => false, 'error' => 'bad_url'|'blocked'|'unreachable'|'not_html'|'too_big'|'http_<code>'].
 */
function inspect_fetch(string $url): array {
    $redirects = 0;
    $started = microtime(true);
    while (true) {
        $p = parse_url($url);
        $scheme = strtolower($p['scheme'] ?? '');
        $host = strtolower($p['host'] ?? '');
        if (!in_array($scheme, ['http', 'https'], true) || $host === '' || isset($p['port']) || isset($p['user'])) {
            return ['ok' => false, 'error' => 'bad_url'];
        }
        if (filter_var($host, FILTER_VALIDATE_IP) || str_contains($host, '[')) return ['ok' => false, 'error' => 'blocked'];
        $ip = inspect_public_ip($host);
        if ($ip === null) return ['ok' => false, 'error' => 'blocked'];
        if ($ip === '') return ['ok' => false, 'error' => 'unreachable'];
        $port = $scheme === 'https' ? 443 : 80;

        $body = '';
        $tooBig = false;
        $headers = [];
        $ch = curl_init($url);
        curl_setopt_array($ch, [
            CURLOPT_RESOLVE           => ["$host:$port:$ip"],
            CURLOPT_PROTOCOLS         => CURLPROTO_HTTP | CURLPROTO_HTTPS,
            CURLOPT_FOLLOWLOCATION    => false,
            CURLOPT_CONNECTTIMEOUT    => 5,
            CURLOPT_TIMEOUT           => 10,
            CURLOPT_USERAGENT         => INSPECT_UA,
            CURLOPT_HTTPHEADER        => ['Accept: text/html,application/xhtml+xml;q=0.9,*/*;q=0.5', 'Accept-Language: en-CA,en;q=0.8'],
            CURLOPT_ENCODING          => '',
            CURLOPT_HEADERFUNCTION    => function ($ch, $line) use (&$headers) {
                $parts = explode(':', $line, 2);
                if (count($parts) === 2) $headers[strtolower(trim($parts[0]))] = trim($parts[1]);
                return strlen($line);
            },
            CURLOPT_WRITEFUNCTION     => function ($ch, $chunk) use (&$body, &$tooBig) {
                $body .= $chunk;
                if (strlen($body) > INSPECT_MAX_BYTES) { $tooBig = true; return 0; }
                return strlen($chunk);
            },
        ]);
        $okExec = curl_exec($ch);
        $status = (int)curl_getinfo($ch, CURLINFO_RESPONSE_CODE);
        $ttfb   = (float)curl_getinfo($ch, CURLINFO_STARTTRANSFER_TIME);
        curl_close($ch);
        if ($tooBig) return ['ok' => false, 'error' => 'too_big'];
        if ($okExec === false && $status === 0) return ['ok' => false, 'error' => 'unreachable'];

        if ($status >= 300 && $status < 400 && isset($headers['location'])) {
            if (++$redirects > 4) return ['ok' => false, 'error' => 'unreachable'];
            $url = inspect_resolve_url($url, $headers['location']);
            if ($url === '') return ['ok' => false, 'error' => 'bad_url'];
            continue;
        }
        if ($status >= 400) return ['ok' => false, 'error' => 'http_' . $status];
        $type = strtolower($headers['content-type'] ?? 'text/html');
        if (!str_contains($type, 'html')) return ['ok' => false, 'error' => 'not_html'];
        return [
            'ok' => true, 'url' => $url, 'status' => $status, 'html' => $body,
            'bytes' => strlen($body), 'ttfb_ms' => (int)round($ttfb * 1000),
            'ms' => (int)round((microtime(true) - $started) * 1000),
            'https' => $scheme === 'https', 'redirects' => $redirects,
            'server' => substr($headers['server'] ?? '', 0, 60),
        ];
    }
}

/** Resolves a Location header against the current URL. */
function inspect_resolve_url(string $base, string $loc): string {
    $loc = trim($loc);
    if (preg_match('#^https?://#i', $loc)) return $loc;
    $b = parse_url($base);
    if (str_starts_with($loc, '//')) return ($b['scheme'] ?? 'https') . ':' . $loc;
    $root = ($b['scheme'] ?? 'https') . '://' . ($b['host'] ?? '');
    if (str_starts_with($loc, '/')) return $root . $loc;
    $dir = preg_replace('#/[^/]*$#', '/', $b['path'] ?? '/');
    return $root . $dir . $loc;
}

/** Pulls the facts an audit needs out of the page. Nothing here is trusted. */
function inspect_facts(array $page): array {
    $html = $page['html'];
    $doc = new DOMDocument();
    libxml_use_internal_errors(true);
    $doc->loadHTML('<?xml encoding="utf-8"?>' . $html, LIBXML_NONET | LIBXML_NOERROR | LIBXML_NOWARNING);
    libxml_clear_errors();
    $xp = new DOMXPath($doc);
    $t = fn(string $q) => trim(preg_replace('/\s+/u', ' ', (string)($xp->query($q)->item(0)?->textContent ?? '')) ?? '');
    $attr = function (string $q, string $a) use ($xp): string {
        $n = $xp->query($q)->item(0);
        return $n instanceof DOMElement ? trim($n->getAttribute($a)) : '';
    };
    $list = function (string $q, int $max) use ($xp): array {
        $out = [];
        foreach ($xp->query($q) as $n) {
            $s = trim(preg_replace('/\s+/u', ' ', $n->textContent) ?? '');
            if ($s !== '') $out[] = mb_substr($s, 0, 120);
            if (count($out) >= $max) break;
        }
        return $out;
    };

    $imgs = $xp->query('//img');
    $noAlt = 0;
    foreach ($imgs as $img) if ($img instanceof DOMElement && !$img->hasAttribute('alt')) $noAlt++;
    $tel = $xp->query('//a[starts-with(translate(@href,"TEL","tel"),"tel:")]')->length;
    $mail = $xp->query('//a[starts-with(translate(@href,"MAILTO","mailto"),"mailto:")]')->length;

    $jsonLdTypes = [];
    foreach ($xp->query('//script[@type="application/ld+json"]') as $s) {
        if (preg_match_all('/"@type"\s*:\s*"([A-Za-z]+)"/', $s->textContent, $m)) {
            $jsonLdTypes = array_merge($jsonLdTypes, $m[1]);
        }
    }

    $scriptCount = $xp->query('//script[@src]')->length;
    $styleCount = $xp->query('//link[@rel="stylesheet"]')->length;

    // Visible text: drop scripts, styles and hidden template bits.
    foreach (['//script', '//style', '//noscript', '//template', '//svg'] as $q) {
        foreach (iterator_to_array($xp->query($q)) as $n) $n->parentNode?->removeChild($n);
    }
    $bodyText = trim(preg_replace('/\s+/u', ' ', (string)($xp->query('//body')->item(0)?->textContent ?? '')) ?? '');
    $year = preg_match_all('/(?:©|&copy;|copyright)\s*(?:\d{4}\s*[-–]\s*)?(\d{4})/iu', $bodyText, $ym) ? max(array_map('intval', $ym[1])) : null;

    $lower = strtolower($html);
    $builder = '';
    $gen = strtolower($attr('//meta[@name="generator"]', 'content'));
    foreach (['wordpress' => 'WordPress', 'wix' => 'Wix', 'squarespace' => 'Squarespace', 'shopify' => 'Shopify', 'godaddy' => 'GoDaddy builder', 'weebly' => 'Weebly', 'webflow' => 'Webflow', 'elementor' => 'Elementor'] as $needle => $name) {
        if (str_contains($gen, $needle) || str_contains($lower, 'wp-content') && $needle === 'wordpress' || str_contains($lower, $needle . '.com/') && $needle !== 'wordpress') {
            $builder = $name; break;
        }
    }

    return [
        'final_url'           => $page['url'],
        'https'               => $page['https'],
        'redirects'           => $page['redirects'],
        'server_response_ms'  => $page['ttfb_ms'],
        'total_fetch_ms'      => $page['ms'],
        'html_kb'             => (int)round($page['bytes'] / 1024),
        'title'               => mb_substr($t('//title'), 0, 160),
        'meta_description'    => mb_substr($attr('//meta[translate(@name,"DESCRIPTION","description")="description"]', 'content'), 0, 300),
        'has_viewport_meta'   => $xp->query('//meta[@name="viewport"]')->length > 0,
        'lang'                => $attr('//html', 'lang'),
        'canonical'           => $attr('//link[@rel="canonical"]', 'href') !== '',
        'og_tags'             => $xp->query('//meta[starts-with(@property,"og:")]')->length,
        'h1'                  => $list('//h1', 3),
        'h2'                  => $list('//h2', 8),
        'images'              => $imgs->length,
        'images_missing_alt'  => $noAlt,
        'scripts'             => $scriptCount,
        'stylesheets'         => $styleCount,
        'forms'               => $xp->query('//form')->length,
        'tap_to_call_links'   => $tel,
        'email_links'         => $mail,
        'phone_number_in_text'=> (bool)preg_match('/\(?\b\d{3}\)?[\s.-]?\d{3}[\s.-]?\d{4}\b/', $bodyText),
        'schema_types'        => array_values(array_unique(array_slice($jsonLdTypes, 0, 10))),
        'site_builder'        => $builder,
        'latest_copyright_year' => $year,
        'word_count'          => str_word_count($bodyText),
        'text_excerpt'        => mb_substr($bodyText, 0, 4000),
    ];
}
