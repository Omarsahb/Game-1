<?php
// api.php (new file, goes next to index.html)
// Google sign-in, coins, the store and the admin panel. Every coin and every upgrade is counted here, not in the browser.
header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');
header('X-Content-Type-Options: nosniff');
function out(array $a, int $code = 200): void { http_response_code($code); echo json_encode($a, JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE); exit; }
set_exception_handler(function ($e) { error_log('dawn api: ' . $e->getMessage()); out(['error' => 'server'], 500); });
if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'POST') out(['game' => 'dawn']);
// only our own page may call this
if (stripos($_SERVER['CONTENT_TYPE'] ?? '', 'application/json') !== 0) out(['error' => 'bad'], 415);
$org = $_SERVER['HTTP_ORIGIN'] ?? '';
if ($org !== '' && strcasecmp((string)preg_replace('~^https?://~i', '', $org), $_SERVER['HTTP_HOST'] ?? '') !== 0) out(['error' => 'origin'], 403);
$m = json_decode(file_get_contents('php://input', false, null, 0, 30000) ?: '', true, 8);
if (!is_array($m)) out(['error' => 'bad'], 400);
$C = require (getenv('DAWN_CONFIG') ?: __DIR__ . '/config.php');

const CARS = 10, KM = [3.427, 3.467, 3.532, 4.408, 4.389, 4.447, 4.445, 4.850, 3.523, 3.939], KINDS = ['speed', 'accel', 'grip', 'nitro'], MAXLV = 5, FREE_PAINTS = 8, PAINTS = 12;
const DEF = ['first' => 300, 'second' => 200, 'third' => 150, 'other' => 100, 'takedown' => 10, 'online' => 50, 'welcome' => 500, 'daycap' => 15000, 'upgrade' => 400, 'paint' => 1500];
const LIM = ['first' => 100000, 'second' => 100000, 'third' => 100000, 'other' => 100000, 'takedown' => 1000, 'online' => 500, 'welcome' => 100000, 'daycap' => 10000000, 'upgrade' => 100000, 'paint' => 1000000];
// per car, in percent of the normal car: [lowest, highest]
const TUNE = ['top' => [70, 150], 'acc' => [70, 170], 'grip' => [80, 130], 'slide' => [70, 150], 'mass' => [50, 300], 'price' => [0, 1000000]];
const MINE = ['top' => [100, 150], 'acc' => [100, 200], 'grip' => [100, 140], 'nitro' => [0, 1], 'shield' => [0, 1]];

/* ---------- storage: one SQLite file, outside the public folder when the host allows it ---------- */
function folder(): string {
  if ($d = getenv('DAWN_DATA')) return $d;
  $up = dirname(__DIR__) . '/dawn-data'; if (is_dir($up) || @mkdir($up, 0700)) { if (is_writable($up)) return $up; }
  $in = __DIR__ . '/data'; if (!is_dir($in)) { @mkdir($in, 0700); } if (!is_file("$in/.htaccess")) @file_put_contents("$in/.htaccess", "Require all denied\nDeny from all\n"); return $in;
}
$DIR = folder();
$db = new PDO("sqlite:$DIR/dawn.sqlite", null, null, [PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION, PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC]);
$db->exec('PRAGMA busy_timeout=5000');
$db->exec('CREATE TABLE IF NOT EXISTS users(id INTEGER PRIMARY KEY, sub TEXT UNIQUE NOT NULL, email TEXT NOT NULL, name TEXT NOT NULL, pic TEXT, coins INTEGER NOT NULL DEFAULT 0, own TEXT NOT NULL DEFAULT \'{}\', races INTEGER NOT NULL DEFAULT 0, wins INTEGER NOT NULL DEFAULT 0, earned INTEGER NOT NULL DEFAULT 0, day TEXT, dayc INTEGER NOT NULL DEFAULT 0, banned INTEGER NOT NULL DEFAULT 0, made INTEGER, seen INTEGER);
CREATE TABLE IF NOT EXISTS sessions(h TEXT PRIMARY KEY, uid INTEGER NOT NULL, exp INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS runs(id TEXT PRIMARY KEY, uid INTEGER UNIQUE NOT NULL, map INTEGER, laps INTEGER, level INTEGER, t REAL);
CREATE TABLE IF NOT EXISTS settings(k TEXT PRIMARY KEY, v TEXT NOT NULL)');
$q = function (string $s, array $p = []) use ($db) { $x = $db->prepare($s); $x->execute($p); return $x; };
$int = fn($k, $lo, $hi, $d = 0) => is_numeric($m[$k] ?? null) ? max($lo, min($hi, (int)round((float)$m[$k]))) : $d;
$str = fn($k, $n = 200) => is_string($m[$k] ?? null) ? mb_substr($m[$k], 0, $n) : '';

function settings($q): array {
  $s = []; foreach ($q('SELECT k,v FROM settings') as $r) $s[$r['k']] = json_decode($r['v'], true);
  $g = array_merge(DEF, array_intersect_key($s['game'] ?? [], DEF)); $cars = [];
  for ($i = 0; $i < CARS; $i++) { $c = $s['cars'][$i] ?? []; $o = ['name' => (string)($c['name'] ?? '')]; foreach (TUNE as $k => [$lo, $hi]) $o[$k] = max($lo, min($hi, (int)($c[$k] ?? ($k === 'price' ? 0 : 100)))); if ($i === 0) $o['price'] = 0; $cars[] = $o; } // the first car is always free
  $mine = []; foreach (MINE as $k => [$lo, $hi]) $mine[$k] = max($lo, min($hi, (int)($s['mine'][$k] ?? $lo)));
  return ['game' => $g, 'cars' => $cars, 'mine' => $mine];
}
$S = settings($q);

/* ---------- who is calling ---------- */
$https = ($_SERVER['HTTPS'] ?? '') === 'on' || ($_SERVER['HTTP_X_FORWARDED_PROTO'] ?? '') === 'https';
$cookie = fn(string $v, int $exp) => setcookie('dawn', $v, ['expires' => $exp, 'path' => '/', 'secure' => $https, 'httponly' => true, 'samesite' => 'Lax']);
$admin = fn($u) => $u && in_array(strtolower($u['email']), array_map('strtolower', $C['admins'] ?? []), true);
$tok = is_string($_COOKIE['dawn'] ?? null) ? $_COOKIE['dawn'] : ''; $U = null;
if ($tok !== '') { $U = $q('SELECT u.* FROM sessions s JOIN users u ON u.id=s.uid WHERE s.h=? AND s.exp>?', [hash('sha256', $tok), time()])->fetch() ?: null; if ($U && $U['banned'] && !$admin($U)) $U = null; }
$own = function ($u) { $o = json_decode($u['own'], true) ?: []; return ['up' => (object)($o['up'] ?? []), 'paints' => array_values($o['paints'] ?? []), 'cars' => array_values($o['cars'] ?? [])]; };
$view = function ($u) use ($own, $admin, $S) { if (!$u) return null; $a = $admin($u); $r = ['name' => $u['name'], 'pic' => $u['pic'], 'coins' => (int)$u['coins'], 'races' => (int)$u['races'], 'wins' => (int)$u['wins'], 'admin' => $a] + $own($u); if ($a) $r['mine'] = $S['mine']; return $r; };
$pub = ['client' => (string)($C['google_client_id'] ?? ''), 'game' => $S['game'], 'cars' => $S['cars']];
$need = function () use (&$U) { if (!$U) out(['error' => 'login'], 401); };
$boss = function () use (&$U, $admin) { if (!$admin($U)) out(['error' => 'admin'], 403); };
$fresh = function () use (&$U, $q) { $U = $q('SELECT * FROM users WHERE id=?', [$U['id']])->fetch(); };
// one writer at a time, so coins can never be spent twice
$tx = function (callable $f) use ($db) { $db->exec('BEGIN IMMEDIATE'); try { $r = $f(); $db->exec('COMMIT'); return $r; } catch (Throwable $e) { $db->exec('ROLLBACK'); throw $e; } };

/* ---------- Google: check the signed token ourselves ---------- */
function certs(array $C, string $dir, bool $again): array {
  if (isset($C['certs_file'])) return json_decode(file_get_contents($C['certs_file']), true);
  $f = "$dir/google-certs.json"; if (is_file($f) && filemtime($f) > time() - ($again ? 60 : 14400)) return json_decode(file_get_contents($f), true) ?: [];
  $c = curl_init('https://www.googleapis.com/oauth2/v1/certs'); curl_setopt_array($c, [CURLOPT_RETURNTRANSFER => true, CURLOPT_TIMEOUT => 8]); $b = curl_exec($c); $j = is_string($b) && curl_getinfo($c, CURLINFO_HTTP_CODE) === 200 ? json_decode($b, true) : null;
  if (is_array($j) && $j) { file_put_contents($f, $b, LOCK_EX); return $j; } return is_file($f) ? (json_decode(file_get_contents($f), true) ?: []) : [];
}
function google(string $jwt, array $C, string $dir): ?array {
  $p = explode('.', $jwt); if (count($p) !== 3 || empty($C['google_client_id'])) return null;
  $d = fn($s) => (string)base64_decode(strtr($s, '-_', '+/')); $h = json_decode($d($p[0]), true); $b = json_decode($d($p[1]), true);
  if (!is_array($h) || !is_array($b) || ($h['alg'] ?? '') !== 'RS256' || !is_string($h['kid'] ?? null)) return null;
  $k = certs($C, $dir, false); if (!isset($k[$h['kid']])) $k = certs($C, $dir, true); if (!isset($k[$h['kid']])) return null;
  if (openssl_verify("$p[0].$p[1]", $d($p[2]), $k[$h['kid']], OPENSSL_ALGO_SHA256) !== 1) return null;
  if (!hash_equals($C['google_client_id'], (string)($b['aud'] ?? '')) || !in_array($b['iss'] ?? '', ['accounts.google.com', 'https://accounts.google.com'], true)) return null;
  if ((int)($b['exp'] ?? 0) < time() - 30 || (int)($b['iat'] ?? 0) > time() + 300 || empty($b['sub']) || empty($b['email']) || !filter_var($b['email_verified'] ?? false, FILTER_VALIDATE_BOOLEAN)) return null;
  return $b;
}

switch ($m['a'] ?? '') {
  case 'me': out($pub + ['user' => $view($U)]);
  case 'login':
    $g = google($str('credential', 5000), $C, $DIR); if (!$g) out(['error' => 'google'], 401);
    $nm = trim(preg_replace('/[\x00-\x1f<>]/u', '', (string)($g['given_name'] ?? $g['name'] ?? 'Driver'))) ?: 'Driver'; $nm = mb_substr($nm, 0, 14); $pic = preg_match('~^https://[a-z0-9.-]+\.googleusercontent\.com/~i', (string)($g['picture'] ?? '')) ? $g['picture'] : null;
    $q('INSERT INTO users(sub,email,name,pic,coins,made,seen) VALUES(?,?,?,?,?,?,?) ON CONFLICT(sub) DO UPDATE SET email=excluded.email,name=excluded.name,pic=excluded.pic,seen=excluded.seen', [$g['sub'], strtolower($g['email']), $nm, $pic, $S['game']['welcome'], time(), time()]);
    $U = $q('SELECT * FROM users WHERE sub=?', [$g['sub']])->fetch(); if ($U['banned'] && !$admin($U)) out(['error' => 'banned'], 403);
    $t = bin2hex(random_bytes(32)); $exp = time() + 60 * 86400; $q('INSERT INTO sessions VALUES(?,?,?)', [hash('sha256', $t), $U['id'], $exp]); $q('DELETE FROM sessions WHERE exp<?', [time()]); $cookie($t, $exp);
    out($pub + ['user' => $view($U)]);
  case 'logout': if ($tok !== '') $q('DELETE FROM sessions WHERE h=?', [hash('sha256', $tok)]); $cookie('', 1); out(['ok' => 1]);

  // a race is opened when it starts and paid once when it ends; the clock here decides whether that was possible
  case 'start': $need(); $id = bin2hex(random_bytes(12)); $q('INSERT OR REPLACE INTO runs VALUES(?,?,?,?,?,?)', [$id, $U['id'], $int('map', 0, count(KM) - 1), $int('laps', 1, 5, 1), $int('level', 0, 2, 1), microtime(true)]); $q('UPDATE users SET seen=? WHERE id=?', [time(), $U['id']]); out(['run' => $id]);
  case 'finish': $need();
    $r = $tx(function () use ($q, $U, $S, $str, $int, $admin) {
      $run = $q('SELECT * FROM runs WHERE id=? AND uid=?', [$str('run', 40), $U['id']])->fetch(); if (!$run) return ['error' => 'run'];
      $q('DELETE FROM runs WHERE id=?', [$run['id']]);
      $fast = max(array_column($S['cars'], 'top')) / 100 * 1.1; if ($admin($U)) $fast *= $S['mine']['top'] / 100;
      $sec = microtime(true) - $run['t']; if ($sec < KM[$run['map']] * 1000 * $run['laps'] / (135 * $fast) || $sec > 5400) return ['error' => 'time'];
      $pos = $int('pos', 1, 20, 20); $field = $int('field', 1, 20, 1); $G = $S['game']; $people = $int('people', 1, 12, 1);
      $base = $field < 2 ? 0 : [1 => $G['first'], 2 => $G['second'], 3 => $G['third']][$pos] ?? $G['other']; $len = .2 + .4 * $run['laps']; $lv = [.8, 1, 1.25][$run['level']];
      $race = (int)round($base * $len * $lv); $down = $int('downs', 0, 10) * $G['takedown']; $online = $people > 1 ? (int)round(($race + $down) * $G['online'] / 100) : 0; $sum = $race + $down + $online;
      $u = $q('SELECT * FROM users WHERE id=?', [$U['id']])->fetch(); $day = gmdate('Y-m-d'); $had = $u['day'] === $day ? (int)$u['dayc'] : 0; $pay = max(0, min($sum, $G['daycap'] - $had));
      $q('UPDATE users SET coins=coins+?,earned=earned+?,races=races+1,wins=wins+?,day=?,dayc=? WHERE id=?', [$pay, $pay, $pos === 1 && $field > 1 ? 1 : 0, $day, $had + $pay, $U['id']]);
      return ['race' => $race, 'down' => $down, 'online' => $online, 'pay' => $pay, 'capped' => $pay < $sum];
    }); if (isset($r['error'])) out($r, 409); $fresh(); out($r + ['user' => $view($U)]);

  case 'buy': $need();
    $r = $tx(function () use ($q, $U, $S, $str, $int, $admin) {
      $u = $q('SELECT * FROM users WHERE id=?', [$U['id']])->fetch(); $o = (json_decode($u['own'], true) ?: []) + ['up' => [], 'paints' => [], 'cars' => []]; $G = $S['game']; $w = $str('what', 10); $i = $int('i', 0, 99, -1);
      if ($w === 'up') { $k = $str('kind', 10); if ($i < 0 || $i >= CARS || !in_array($k, KINDS, true)) return 'bad'; if ($S['cars'][$i]['price'] > 0 && !in_array($i, $o['cars'], true) && !$admin($u)) return 'car'; $lv = (int)($o['up'][$i][$k] ?? 0); if ($lv >= MAXLV) return 'max'; $cost = (int)round($G['upgrade'] * ($lv + 1) ** 1.45 / 10) * 10; $o['up'][$i][$k] = $lv + 1; }
      elseif ($w === 'paint') { if ($i < FREE_PAINTS || $i >= PAINTS || in_array($i, $o['paints'], true)) return 'bad'; $cost = $G['paint']; $o['paints'][] = $i; }
      elseif ($w === 'car') { if ($i < 0 || $i >= CARS || in_array($i, $o['cars'], true) || $S['cars'][$i]['price'] < 1) return 'bad'; $cost = $S['cars'][$i]['price']; $o['cars'][] = $i; }
      else return 'bad';
      if ($admin($u)) $cost = 0; if ($u['coins'] < $cost) return 'coins';
      $q('UPDATE users SET coins=coins-?,own=? WHERE id=?', [$cost, json_encode(['up' => (object)$o['up'], 'paints' => array_values($o['paints']), 'cars' => array_values($o['cars'])]), $u['id']]); return '';
    }); if ($r) out(['error' => $r], 409); $fresh(); out(['user' => $view($U)]);

  case 'admin_users': $boss(); $f = '%' . str_replace(['\\', '%', '_'], ['\\\\', '\\%', '\\_'], $str('find', 60)) . '%';
    out(['total' => (int)$q('SELECT COUNT(*) FROM users')->fetchColumn(), 'users' => $q("SELECT id,name,email,coins,races,wins,banned,seen,id=".(int)$U['id']." AS me FROM users WHERE name LIKE ? ESCAPE '\\' OR email LIKE ? ESCAPE '\\' ORDER BY seen DESC LIMIT 60", [$f, $f])->fetchAll()]);
  case 'admin_coins': $boss(); $q('UPDATE users SET coins=MAX(0,MIN(100000000,coins+?)) WHERE id=?', [$int('n', -10000000, 10000000), $int('id', 1, PHP_INT_MAX)]); $fresh(); out(['ok' => 1, 'user' => $view($U)]);
  case 'admin_ban': $boss(); $id = $int('id', 1, PHP_INT_MAX); if ($id === (int)$U['id']) out(['error' => 'self'], 409); $q('UPDATE users SET banned=? WHERE id=?', [$int('on', 0, 1), $id]); if ($int('on', 0, 1)) $q('DELETE FROM sessions WHERE uid=?', [$id]); out(['ok' => 1]);
  case 'admin_save': $boss(); $set = fn($k, $v) => $q('INSERT INTO settings VALUES(?,?) ON CONFLICT(k) DO UPDATE SET v=excluded.v', [$k, json_encode($v, JSON_UNESCAPED_UNICODE)]);
    if (is_array($m['cars'] ?? null)) { $v = $S['cars']; foreach ($m['cars'] as $i => $c) if (is_int($i) && isset($v[$i]) && is_array($c)) { foreach (TUNE as $k => [$lo, $hi]) if (is_numeric($c[$k] ?? null)) $v[$i][$k] = max($lo, min($hi, (int)round((float)$c[$k]))); if (is_string($c['name'] ?? null)) $v[$i]['name'] = mb_substr(trim(preg_replace('/[\x00-\x1f<>]/u', '', $c['name'])), 0, 12); } $set('cars', $v); }
    if (is_array($m['game'] ?? null)) { $v = $S['game']; foreach (LIM as $k => $hi) if (is_numeric($m['game'][$k] ?? null)) $v[$k] = max(0, min($hi, (int)round((float)$m['game'][$k]))); $set('game', $v); }
    if (is_array($m['mine'] ?? null)) { $v = $S['mine']; foreach (MINE as $k => [$lo, $hi]) if (is_numeric($m['mine'][$k] ?? null)) $v[$k] = max($lo, min($hi, (int)round((float)$m['mine'][$k]))); $set('mine', $v); }
    $S = settings($q); $pub['game'] = $S['game']; $pub['cars'] = $S['cars']; $w = $view($U); $w['mine'] = $S['mine']; out($pub + ['user' => $w]);
  default: out(['error' => 'bad'], 400);
}
