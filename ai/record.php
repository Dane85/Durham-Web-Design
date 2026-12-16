<?php
/**
 * Durham Web Design: keeps enquiries, support requests and proposal acceptances
 * on this site (they used to be copied to the Epic OS dashboard).
 *
 *   POST /ai/record.php {"type":"lead",   "name","business","email","phone","website","pkg","notes","channel"}
 *   POST /ai/record.php {"type":"ticket", "property_name","client_name","client_email","category","priority","title","notes","meeting_requested"}
 *   POST /ai/record.php {"type":"accept", "id","name","email","business","build_tier","care_tier","total_deposit","total_price","proposal_url"}
 *
 * Public, write only: this site's own pages post here and Dane reads the records
 * on /ai/tools/ (Inbox). No AI is used and nothing is sent to anyone.
 * Limits: 8 per visitor per hour, 25 per day.
 */

declare(strict_types=1);

require __DIR__ . '/lib.php';

if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'POST') ai_out(405, ['error' => 'method_not_allowed']);
ai_require_origin();

$in = ai_read_json(12000);
if (!empty($in['botcheck'])) ai_out(200, ['success' => true, 'ok' => true]);

$ipKey = ai_ip_key();
if (!ai_allow_hit('rec-ip1h-' . $ipKey, 8, 3600) || !ai_allow_hit('rec-ipday-' . $ipKey, 25, 86400)) {
    ai_out(429, ['success' => false, 'error' => 'slow_down']);
}

$email = function (mixed $v): string {
    $v = ai_clean($v, 160);
    return ($v !== '' && filter_var($v, FILTER_VALIDATE_EMAIL)) ? $v : '';
};
$type = is_string($in['type'] ?? null) ? $in['type'] : '';

if ($type === 'lead') {
    $data = [
        'name'     => ai_clean($in['name'] ?? '', 120),
        'business' => ai_clean($in['business'] ?? '', 160),
        'email'    => $email($in['email'] ?? ''),
        'phone'    => ai_clean($in['phone'] ?? '', 40),
        'website'  => ai_clean($in['website'] ?? '', 300),
        'pkg'      => ai_clean($in['pkg'] ?? '', 200),
        'notes'    => ai_clean($in['notes'] ?? '', 3000),
        'channel'  => ai_clean($in['channel'] ?? 'Website form', 80),
    ];
    if ($data['name'] === '' || ($data['email'] === '' && $data['phone'] === '')) ai_out(400, ['success' => false, 'error' => 'bad_request']);
} elseif ($type === 'ticket') {
    $data = [
        'project_id'        => ai_clean($in['project_id'] ?? '', 40),
        'property_name'     => ai_clean($in['property_name'] ?? '', 160),
        'client_name'       => ai_clean($in['client_name'] ?? '', 120),
        'client_email'      => $email($in['client_email'] ?? ''),
        'category'          => ai_clean($in['category'] ?? '', 80),
        'priority'          => ai_clean($in['priority'] ?? '', 40),
        'title'             => ai_clean($in['title'] ?? '', 200),
        'notes'             => ai_clean($in['notes'] ?? '', 4000),
        'meeting_requested' => ai_clean($in['meeting_requested'] ?? '', 40),
    ];
    if ($data['client_name'] === '' || $data['client_email'] === '' || $data['title'] === '') ai_out(400, ['success' => false, 'error' => 'bad_request']);
} elseif ($type === 'accept') {
    $data = [
        'proposal_id'   => ai_clean($in['id'] ?? '', 40),
        'name'          => ai_clean($in['name'] ?? '', 120),
        'email'         => $email($in['email'] ?? ''),
        'business'      => ai_clean($in['business'] ?? '', 160),
        'client_name'   => ai_clean($in['client_name'] ?? '', 120),
        'phone'         => ai_clean($in['phone'] ?? '', 40),
        'build_tier'    => ai_clean($in['build_tier'] ?? '', 120),
        'care_tier'     => ai_clean($in['care_tier'] ?? '', 120),
        'total_deposit' => ai_clean(is_scalar($in['total_deposit'] ?? null) ? (string)$in['total_deposit'] : '', 40),
        'total_price'   => ai_clean($in['total_price'] ?? '', 40),
        'proposal_url'  => ai_clean($in['proposal_url'] ?? '', 300),
    ];
    if ($data['name'] === '' || $data['email'] === '') ai_out(400, ['success' => false, 'error' => 'bad_request']);
} else {
    ai_out(400, ['success' => false, 'error' => 'bad_request']);
}

$id = ai_record_save($type, $data);
if ($id === null) ai_out(500, ['success' => false, 'error' => 'not_saved']);

// Mark the proposal itself as accepted, so the tools page can show it.
if ($type === 'accept' && preg_match('/^AI-[A-Z2-9]{10}$/', $data['proposal_id'])) {
    $path = ai_data_dir('proposals') . '/' . $data['proposal_id'] . '.json';
    $p = ai_read_file_json($path);
    if ($p && empty($p['accepted'])) {
        $p['accepted'] = ['name' => $data['name'], 'email' => $data['email'], 'at' => time(), 'record' => $id];
        ai_write_json($path, $p);
    }
}

ai_out(200, ['success' => true, 'ok' => true, 'id' => $id]);
