<?php
/**
 * Durham Web Design: back end for Dane's private tools page (/ai/tools/).
 *
 *   POST {"action":"status"}                     -> signed_in, tools_on, spend
 *   POST {"action":"sign_in","password":"..."}  -> sets a 14-day cookie
 *   POST {"action":"sign_out"}
 *   POST {"action":"drafts"}                     -> lead reply drafts, newest first
 *   POST {"action":"draft_status","id","status"} -> new | done | archived
 *   POST {"action":"audits"}                     -> recent website checks
 *
 * Tools stay off until AI_TOOLS_PASSWORD is set in /etc/epic-ops.env.
 */

declare(strict_types=1);

require __DIR__ . '/lib.php';

if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'POST') ai_out(405, ['error' => 'method_not_allowed']);
ai_require_origin();
$in = ai_read_json(4000);
$action = $in['action'] ?? '';

if ($action === 'status') {
    $on = ai_tools_secret() !== '';
    $signed = $on && ai_tools_signed_in();
    ai_out(200, ['tools_on' => $on, 'signed_in' => $signed, 'spend' => $signed ? ai_spend_summary() : null]);
}

if ($action === 'sign_in') {
    if (ai_tools_secret() === '') ai_out(503, ['error' => 'tools_off']);
    if (!ai_allow_hit('signin-' . ai_ip_key(), 5, 900)) ai_out(429, ['error' => 'slow_down']);
    $ok = ai_tools_sign_in(is_string($in['password'] ?? null) ? $in['password'] : '');
    if (!$ok) { usleep(400000); ai_out(401, ['error' => 'wrong_password']); }
    ai_out(200, ['ok' => true]);
}

if ($action === 'sign_out') {
    ai_tools_sign_out();
    ai_out(200, ['ok' => true]);
}

ai_require_tools();

if ($action === 'drafts') {
    $rows = [];
    foreach (glob(ai_data_dir('drafts') . '/*.json') ?: [] as $f) {
        $d = ai_read_file_json($f);
        if ($d) $rows[] = $d;
    }
    usort($rows, fn($a, $b) => $b['at'] <=> $a['at']);
    ai_out(200, ['ok' => true, 'drafts' => array_slice($rows, 0, 60)]);
}

if ($action === 'draft_status') {
    $id = (string)($in['id'] ?? '');
    $status = (string)($in['status'] ?? '');
    if (!preg_match('/^\d{8}-\d{6}-[a-z2-9]{6}$/', $id) || !in_array($status, ['new', 'done', 'archived'], true)) {
        ai_out(400, ['error' => 'bad_request']);
    }
    $path = ai_data_dir('drafts') . '/' . $id . '.json';
    $d = ai_read_file_json($path);
    if (!$d) ai_out(404, ['error' => 'not_found']);
    $d['status'] = $status;
    ai_write_json($path, $d);
    ai_out(200, ['ok' => true]);
}

if ($action === 'audits') {
    $rows = [];
    foreach (glob(ai_data_dir('audits') . '/*.json') ?: [] as $f) {
        $a = ai_read_file_json($f);
        if ($a) $rows[] = ['site' => $a['site'], 'url' => $a['url'], 'business' => $a['business'] ?? '', 'at' => $a['at'],
                           'overall' => $a['report']['overall'] ?? '', 'headline' => $a['report']['headline'] ?? ''];
    }
    usort($rows, fn($a, $b) => $b['at'] <=> $a['at']);
    ai_out(200, ['ok' => true, 'audits' => array_slice($rows, 0, 40)]);
}

ai_out(400, ['error' => 'bad_request']);
