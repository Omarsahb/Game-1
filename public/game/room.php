<?php
// room.php (new file, goes next to index.html)
// Lets players in the same room find each other. Holds each player's latest state for a few seconds, nothing else.
header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');
header('X-Content-Type-Options: nosniff');
const MAX_PLAYERS = 12, ALIVE = 7.0, MAX_STATE = 6000, MAX_SDP = 9000;
function out(array $a, int $code = 200): void { http_response_code($code); echo json_encode($a, JSON_UNESCAPED_SLASHES); exit; }
if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'POST') out(['game' => 'dawn']);
$raw = file_get_contents('php://input', false, null, 0, 90000);
$m = json_decode($raw ?: '', true, 12);
if (!is_array($m)) out(['error' => 'bad'], 400);
$a = $m['a'] ?? '';
if ($a === 'ping') out(['game' => 'dawn']);
$str = fn($k) => is_string($m[$k] ?? null) ? $m[$k] : '';
$room = $str('room'); $id = $str('id'); $key = $str('key');
if (!preg_match('/^dc-[a-z0-9]{4}$/', $room) || !preg_match('/^[a-f0-9]{16}$/', $id) || !preg_match('/^[a-f0-9]{24}$/', $key)) out(['error' => 'bad'], 400);
$dir = __DIR__ . '/rooms';
if (!is_dir($dir)) { @mkdir($dir, 0755, true); @file_put_contents($dir . '/.htaccess', "Require all denied\nDeny from all\n"); @file_put_contents($dir . '/index.html', ''); }
if (random_int(1, 400) === 1) foreach (glob($dir . '/dc-*.json') ?: [] as $f) if (filemtime($f) < time() - 600) @unlink($f);
$fh = @fopen("$dir/$room.json", 'c+');
if (!$fh || !flock($fh, LOCK_EX)) out(['error' => 'busy'], 503);
$d = json_decode(stream_get_contents($fh) ?: '', true);
if (!is_array($d)) $d = [];
$now = microtime(true);
foreach ($d as $k => $p) if ($now - $p['t'] > ALIVE) unset($d[$k]);
$save = function () use (&$d, $fh) { ftruncate($fh, 0); rewind($fh); fwrite($fh, json_encode($d, JSON_UNESCAPED_SLASHES)); fflush($fh); flock($fh, LOCK_UN); fclose($fh); };
if (isset($d[$id]) && !hash_equals($d[$id]['k'], hash('sha256', $key))) { flock($fh, LOCK_UN); out(['error' => 'taken'], 403); }
if ($a === 'leave') { unset($d[$id]); $save(); out(['ok' => 1]); }
if ($a !== 'poll') { flock($fh, LOCK_UN); out(['error' => 'bad'], 400); }
if (!isset($d[$id]) && count($d) >= MAX_PLAYERS) { flock($fh, LOCK_UN); out(['full' => 1]); }
$p = $m['p'] ?? null; $old = $d[$id] ?? ['s' => [], 'p' => new stdClass, 'n' => 0];
if (is_array($p) && strlen(json_encode($p)) <= MAX_STATE) { $old['p'] = $p ?: new stdClass; $old['n'] = max(0, (int)($m['n'] ?? 0)); }
$mail = $old['s'] ?? []; $old['s'] = []; $old['t'] = $now; $old['k'] = hash('sha256', $key); $d[$id] = $old;
foreach (array_slice(is_array($m['sig'] ?? null) ? $m['sig'] : [], 0, 8) as $s) {
  $to = $s['to'] ?? ''; $sdp = $s['s'] ?? ''; $t = $s['t'] ?? '';
  if (is_string($to) && isset($d[$to]) && $to !== $id && is_string($sdp) && strlen($sdp) <= MAX_SDP && in_array($t, ['offer', 'answer'], true)) { $d[$to]['s'][] = ['from' => $id, 's' => $sdp, 't' => $t]; $d[$to]['s'] = array_slice($d[$to]['s'], -16); }
}
$peers = []; foreach ($d as $k => $q) $peers[] = ['id' => $k, 'n' => $q['n'], 'p' => $q['p'] ?: new stdClass];
$save();
out(['peers' => $peers, 'sig' => $mail]);
