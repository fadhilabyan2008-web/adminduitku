/* DuitKu Admin — aplikasi admin terpisah (buka: /admin.html).
   Fitur: login admin, ringkasan, daftar akun yang pernah masuk (dari koleksi "duitku_users"),
   dan masukan pengguna (koleksi "duitku_feedback"). Data keuangan pengguna TIDAK dapat dibaca dari sini.
   Akses: hanya email sama dengan window.DUITKU_DEV_EMAIL (firebase-config.js) yang sudah terverifikasi;
   perlindungan sebenarnya ada pada Firestore Rules (lihat SETUP-FIREBASE.md → "Admin"). */
(function () {
  'use strict';
  var FB = window.DUITKU_FIREBASE || {}, DEMO = /[?&]demo=1/.test(location.search);
  var ADMIN = String(window.DUITKU_DEV_EMAIL || '').trim().toLowerCase();
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var esc = function (x) { return String(x == null ? '' : x).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
  var root = $('#root'), auth = null, db = null, user = null;
  var S = { tab: 'ringkasan', users: [], fb: [], loaded: false, loading: false, err: '', open: {}, busy: false, loginErr: '',
    uf: { q: '', show: 'all', sort: 'login' }, ff: { kind: 'all', status: 'all', q: '', sort: 'new' } };
  var SQ = [['ease', 'Kemudahan'], ['usefulness', 'Manfaat'], ['design', 'Desain'], ['ai', 'Insight / AI'], ['recommend', 'Rekomendasi']];
  var ST = { baru: 'Baru', dibaca: 'Dibaca', selesai: 'Selesai' };
  var ONLINE = 6 * 60 * 1000, DAY = 864e5;

  function toast(m) { var t = $('#toast'); t.textContent = m; t.classList.add('show'); clearTimeout(toast.t); toast.t = setTimeout(function () { t.classList.remove('show'); }, 2200); }
  var SV = function (p, w) { return '<svg viewBox="0 0 24 24" width="' + (w || 16) + '" height="' + (w || 16) + '" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + p + '</svg>'; };
  var IC = { shield: '<path d="M12 3 5 6v5.500c0 4.200 2.900 7.300 7 9 4.100-1.700 7-4.800 7-9V6z"/><path d="M9.500 12l1.800 1.800 3.400-3.600"/>', star: '<path d="m12 3.500 2.600 5.400 5.900.8-4.300 4.100 1.100 5.800L12 16.800l-5.300 2.800 1.100-5.800L3.500 9.700l5.900-.8z"/>', refresh: '<path d="M20 11a8 8 0 0 0-14.500-3.500M4 4v4h4M4 13a8 8 0 0 0 14.500 3.500M20 20v-4h-4"/>', down: '<path d="M12 4v11M7.500 10.500 12 15l4.500-4.500M5 19.500h14"/>', trash: '<path d="M5 7h14M10 7V4.500h4V7M7 7l1 12.500h8L17 7"/>', mail: '<rect x="3.500" y="5.500" width="17" height="13" rx="2.500"/><path d="m4 7.500 8 6 8-6"/>', out: '<path d="M9 4.500H6.500A2 2 0 0 0 4.500 6.500v11a2 2 0 0 0 2 2H9M15 8l4 4-4 4M19 12H9.500"/>' };

  /* ---------- waktu ---------- */
  function ms(v) { return v ? (Date.parse(v) || 0) : 0; }
  function fdate(t) { if (!t) return '-'; return new Date(t).toLocaleString('id-ID', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }); }
  function ago(t) { if (!t) return '-'; var d = Date.now() - t; if (d < 60e3) return 'baru saja'; if (d < 3600e3) return Math.floor(d / 60e3) + ' menit lalu'; if (d < DAY) return Math.floor(d / 3600e3) + ' jam lalu'; if (d < 30 * DAY) return Math.floor(d / DAY) + ' hari lalu'; return fdate(t); }
  function day0(t) { var d = new Date(t); d.setHours(0, 0, 0, 0); return d.getTime(); }

  /* ---------- data ---------- */
  function normU(id, d) { return { id: id, name: d.name || '', email: d.email || '', provider: d.provider || 'Email', created: ms(d.createdAt), login: ms(d.lastLogin), seen: ms(d.lastSeen) || ms(d.lastLogin), logins: +d.logins || 0, device: d.device || '-', lang: d.lang || '' }; }
  function normF(id, d) { return { id: id, kind: d.kind === 'kuesioner' ? 'kuesioner' : 'saran', t: ms(d.at), rating: +d.rating || 0, name: d.name || '', email: d.email || '', ua: d.ua || '', lang: d.lang || '', text: d.text || '', survey: d.survey || null, status: ST[d.status] ? d.status : 'baru' }; }
  function demoData() {
    var n = Date.now(), H = 3600e3, names = [['Muhammad Fadhil Abyan', 'fadhilabyan2008@gmail.com', 'Google', 'Android · Chrome (ponsel)', 14, 0.05, 42], ['Salsa Putri', 'salsa.putri@gmail.com', 'Google', 'Windows · Chrome (komputer)', 9, 3, 18], ['Raka Pratama', 'raka.pr@gmail.com', 'Email', 'Android · Chrome (ponsel)', 6, 20, 11], ['Dimas Aji', 'dimasaji@gmail.com', 'Google', 'Android · Chrome (ponsel)', 5, 26, 7], ['Nadia Rahma', 'nadia.r@gmail.com', 'Google', 'iOS · Safari (ponsel)', 4, 50, 9], ['Fikri Hakim', 'fikri.hakim@yahoo.com', 'Email', 'Windows · Edge (komputer)', 3, 80, 4], ['Putri Ayu', 'putriayu@gmail.com', 'Google', 'Android · Chrome (ponsel)', 2, 120, 3], ['Bagas Wicaksono', 'bagasw@gmail.com', 'Google', 'macOS · Chrome (komputer)', 1, 200, 2], ['Laras Wati', 'laras.wati@gmail.com', 'Email', 'Android · Firefox (ponsel)', 1, 400, 1]];
    var u = names.map(function (x, i) { return normU('u' + i, { name: x[0], email: x[1], provider: x[2], device: x[3], createdAt: new Date(n - x[4] * DAY).toISOString(), lastLogin: new Date(n - x[5] * H).toISOString(), lastSeen: new Date(n - (x[5] * H > 0 && i === 0 ? 2 * 60e3 : x[5] * H)).toISOString(), logins: x[6], lang: 'id-ID' }); });
    var ua = 'Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/158.0.0.0 Mobile Safari/537.36', f = [
      { kind: 'kuesioner', at: '2026-12-03T12:43:44Z', rating: 5, name: 'Muhammad Fadhil Abyan', email: 'fadhilabyan2008@gmail.com', ua: ua, survey: { ease: 'Sangat mudah', usefulness: 'Sangat bermanfaat', design: 'Keren dan profesional', ai: 'Ya, membantu', recommend: 'Pasti', used: ['Beranda & ringkasan saldo', 'Transaksi', 'Dompet', 'Anggaran', 'DuitKu Intelligence'], missing: '', bug: '', extra: '' } },
      { kind: 'saran', at: '2026-12-03T12:42:46Z', rating: 5, name: 'Muhammad Fadhil Abyan', email: 'fadhilabyan2008@gmail.com', ua: ua, text: 'Ya' },
      { kind: 'saran', at: '2026-12-02T09:10:00Z', rating: 3, name: 'Salsa Putri', email: 'salsa.putri@gmail.com', ua: 'Windows Chrome/150', text: 'Tampilannya bagus, tapi aku pengin ada pengingat tagihan lewat notifikasi. Kadang juga lupa catat transaksi kecil, mungkin bisa ada widget cepat.', status: 'dibaca' },
      { kind: 'kuesioner', at: '2026-12-01T20:00:00Z', rating: 4, name: 'Raka Pratama', email: '', ua: ua, survey: { ease: 'Mudah', usefulness: 'Bermanfaat', design: 'Bagus', ai: 'Cukup membantu', recommend: 'Mungkin', used: ['Transaksi', 'Dompet', 'Tabungan'], missing: 'Ekspor ke Excel per kategori', bug: 'Kalender sempat lambat di HP lama', extra: 'Lanjutkan!' }, status: 'selesai' },
      { kind: 'saran', at: '2026-11-30T08:00:00Z', rating: 2, name: 'Dimas Aji', email: 'dimasaji@gmail.com', ua: ua, text: 'Login Google kadang muter lama.' }];
    return { users: u, fb: f.map(function (d, i) { return normF('f' + i, d); }) };
  }
  function load() {
    if (S.loading) return; S.err = ''; S.loading = true; draw();
    if (DEMO) { var d = demoData(); S.users = d.users; S.fb = d.fb; S.loaded = true; S.loading = false; draw(); return; }
    Promise.all([db.collection('duitku_users').limit(3000).get(), db.collection('duitku_feedback').orderBy('at', 'desc').limit(1000).get()]).then(function (r) {
      S.users = r[0].docs.map(function (s) { return normU(s.id, s.data()); }); S.fb = r[1].docs.map(function (s) { return normF(s.id, s.data()); });
      S.loaded = true; S.loading = false; draw();
    }, function (e) { S.err = (e && e.code) || 'error'; S.loading = false; draw(); });
  }
  function setStatus(id, st) { var d = S.fb.filter(function (x) { return x.id === id; })[0]; if (!d) return; var old = d.status; d.status = st; draw(); if (DEMO) return; db.collection('duitku_feedback').doc(id).update({ status: st }).catch(function () { d.status = old; draw(); toast('Gagal memperbarui status'); }); }
  function delFb(id) { if (!confirm('Hapus masukan ini secara permanen?')) return; var keep = S.fb.filter(function (x) { return x.id !== id; }); if (DEMO) { S.fb = keep; draw(); return; } db.collection('duitku_feedback').doc(id).delete().then(function () { S.fb = keep; draw(); toast('Masukan dihapus'); }, function () { toast('Gagal menghapus'); }); }

  /* ---------- auth ---------- */
  function isAdmin(u) { return !!(u && u.email && ADMIN && u.email.toLowerCase() === ADMIN && u.emailVerified); }
  function login(kind, f) {
    S.loginErr = ''; S.busy = true; draw();
    var p;
    if (kind === 'google') p = auth.signInWithPopup(new firebase.auth.GoogleAuthProvider());
    else p = auth.signInWithEmailAndPassword(f.email, f.pass);
    p.catch(function (e) { S.busy = false; var c = e && e.code || ''; S.loginErr = /popup-closed|cancelled/.test(c) ? 'Login dibatalkan.' : /wrong-password|invalid-credential|user-not-found|invalid-login/.test(c) ? 'Email atau kata sandi salah.' : /network/.test(c) ? 'Tidak ada koneksi internet.' : /unauthorized-domain/.test(c) ? 'Domain ini belum ada di Authorized domains Firebase.' : 'Gagal masuk (' + (c || 'error') + ').'; draw(); });
  }

  /* ---------- tampilan: login ---------- */
  function loginView() {
    var wrongAcc = user && !isAdmin(user);
    return '<div class="login"><div class="lg-card"><div class="lg-logo">' + SV(IC.shield, 28) + '</div><h1>DuitKu Admin</h1><p class="muted">Khusus pengembang. Masuk dengan akun admin untuk melihat akun pengguna dan masukan.</p>' +
      (wrongAcc ? '<div class="note">Akun <b>' + esc(user.email || '') + '</b> bukan akun admin' + (user.email && ADMIN && user.email.toLowerCase() === ADMIN && !user.emailVerified ? ' (email belum diverifikasi)' : '') + '.</div><button class="btn ghost" style="width:100%;margin-top:12px" data-a="out">Keluar</button>' :
        '<button class="btn gbtn" data-a="google"' + (S.busy ? ' disabled' : '') + '><svg width="18" height="18" viewBox="0 0 48 48"><path fill="#EA4335" d="M24 9.500c3.500 0 6.600 1.200 9.100 3.600l6.800-6.800C35.800 2.400 30.300 0 24 0 14.600 0 6.500 5.400 2.600 13.200l7.900 6.100C12.400 13.500 17.700 9.500 24 9.500z"/><path fill="#4285F4" d="M46.500 24.500c0-1.600-.1-3.100-.4-4.500H24v9h12.700c-.6 3-2.200 5.500-4.700 7.200l7.600 5.900c4.400-4.100 6.900-10.100 6.900-17.600z"/><path fill="#FBBC05" d="M10.500 28.700A14.500 14.500 0 0 1 9.500 24c0-1.600.3-3.200.8-4.700l-7.900-6.100A24 24 0 0 0 0 24c0 3.900.9 7.500 2.600 10.800l7.900-6.100z"/><path fill="#34A853" d="M24 48c6.500 0 11.900-2.100 15.900-5.800l-7.600-5.900c-2.100 1.400-4.900 2.300-8.300 2.300-6.300 0-11.600-4.200-13.500-9.900l-7.900 6.100C6.500 42.600 14.600 48 24 48z"/></svg> Masuk dengan Google</button>' +
        '<div class="lg-or">atau</div><form data-f="login"><input type="email" name="email" placeholder="Email admin" autocomplete="username" required><input type="password" name="pass" placeholder="Kata sandi" autocomplete="current-password" required><button class="btn" type="submit"' + (S.busy ? ' disabled' : '') + '>Masuk</button></form>') +
      '<div class="lg-err" role="alert">' + esc(S.loginErr) + '</div></div></div>';
  }

  /* ---------- tampilan: ringkasan ---------- */
  function hb(l, n, max, tot) { return '<div class="hb"><span>' + esc(l) + '</span><span class="t"><i style="width:' + (max ? Math.max(3, Math.round(n / max * 100)) : 0) + '%"></i></span><em>' + n + (tot ? ' · ' + Math.round(n / tot * 100) + '%' : '') + '</em></div>'; }
  function tally(arr, fn) { var c = {}; arr.forEach(function (x) { var k = fn(x) || 'Lainnya'; c[k] = (c[k] || 0) + 1; }); return Object.keys(c).map(function (k) { return [k, c[k]]; }).sort(function (a, b) { return b[1] - a[1]; }); }
  function block(title, rows, tot) { var mx = rows.length ? rows[0][1] : 0; return '<div class="card"><h2>' + title + '</h2>' + (rows.length ? rows.slice(0, 6).map(function (r) { return hb(r[0], r[1], mx, tot); }).join('') : '<p class="muted sm">Belum ada data.</p>') + '</div>'; }
  function ringkasan() {
    var u = S.users, n = Date.now(), t0 = day0(n), tot = u.length;
    var online = u.filter(function (x) { return n - x.seen < ONLINE; }).length, a7 = u.filter(function (x) { return n - x.seen < 7 * DAY; }).length, new7 = u.filter(function (x) { return n - x.created < 7 * DAY; }).length, today = u.filter(function (x) { return x.login >= t0; }).length;
    var tiles = [['Total akun', tot, ''], ['Online sekarang', online, ''], ['Login hari ini', today, ''], ['Aktif 7 hari', a7, tot ? Math.round(a7 / tot * 100) + '%' : ''], ['Akun baru 7 hari', new7, '']];
    var h = '<div class="tiles">' + tiles.map(function (t) { return '<div class="tile"><small>' + t[0] + '</small><b>' + t[1] + '</b>' + (t[2] ? '<em>' + t[2] + '</em>' : '') + '</div>'; }).join('') + '</div>';
    var days = [], mx = 1; for (var i = 13; i >= 0; i--) { var s = t0 - i * DAY, c = u.filter(function (x) { return x.created >= s && x.created < s + DAY; }).length; mx = Math.max(mx, c); days.push([new Date(s).getDate(), c]); }
    h += '<div class="two"><div class="card"><h2>Akun baru 14 hari terakhir</h2><div class="bars">' + days.map(function (d) { return '<div><b>' + (d[1] || '') + '</b><i style="height:' + Math.round(d[1] / mx * 100) + '%"></i><span>' + d[0] + '</span></div>'; }).join('') + '</div></div>';
    var recent = u.slice().sort(function (a, b) { return b.seen - a.seen; }).slice(0, 5);
    h += '<div class="card"><h2>Terakhir aktif</h2>' + (recent.length ? recent.map(function (x) { return '<div class="hb" style="grid-template-columns:1fr auto"><span><span class="dot' + (n - x.seen < ONLINE ? ' on' : '') + '"></span>' + esc(x.name || x.email.split('@')[0] || 'Tanpa nama') + '</span><em>' + (n - x.seen < ONLINE ? 'online' : ago(x.seen)) + '</em></div>'; }).join('') : '<p class="muted sm">Belum ada akun.</p>') + '</div></div>';
    h += '<div class="three">' + block('Cara masuk', tally(u, function (x) { return x.provider; }), tot) + block('Perangkat', tally(u, function (x) { return (x.device || '').split(' ·')[0].split(' (')[0]; }), tot) + block('Bahasa', tally(u, function (x) { return (x.lang || '').slice(0, 2).toUpperCase(); }), tot) + '</div>';
    var rated = S.fb.filter(function (x) { return x.rating; }), avg = rated.length ? rated.reduce(function (s, x) { return s + x.rating; }, 0) / rated.length : 0, unread = S.fb.filter(function (x) { return x.status === 'baru'; }).length;
    h += '<div class="card"><div class="fr" style="justify-content:space-between"><div><h2 style="margin:0">Masukan pengguna</h2><p class="muted sm" style="margin:4px 0 0">' + S.fb.length + ' masukan · rata-rata nilai ' + (rated.length ? avg.toFixed(1).replace('.', ',') + ' / 5' : '-') + ' · ' + unread + ' belum dibaca</p></div><button class="btn ghost sm" data-tab="masukan">Buka masukan</button></div></div>';
    h += '<div class="note">Panel ini hanya menampilkan data akun (nama, email, cara masuk, waktu login, perangkat). Data keuangan pengguna tersimpan terpisah dan tidak bisa dibaca admin.</div>';
    return h;
  }

  /* ---------- tampilan: akun ---------- */
  function chips(grp, key, opts) { return '<div class="chips">' + opts.map(function (o) { return '<button class="chip' + (S[grp][key] === o[0] ? ' on' : '') + '" data-ch="' + grp + '|' + key + '|' + o[0] + '">' + o[1] + '</button>'; }).join('') + '</div>'; }
  function usersFiltered() {
    var f = S.uf, q = f.q.trim().toLowerCase(), n = Date.now();
    var o = S.users.filter(function (x) {
      if (q && (x.name + ' ' + x.email).toLowerCase().indexOf(q) < 0) return false;
      if (f.show === 'online') return n - x.seen < ONLINE;
      if (f.show === 'a7') return n - x.seen < 7 * DAY;
      if (f.show === 'idle') return n - x.seen >= 30 * DAY;
      return true;
    });
    o.sort(function (a, b) { return f.sort === 'new' ? b.created - a.created : f.sort === 'count' ? b.logins - a.logins : f.sort === 'name' ? (a.name || a.email).localeCompare(b.name || b.email) : b.login - a.login; });
    return o;
  }
  function akun() {
    var l = usersFiltered(), n = Date.now(), f = S.uf;
    var h = '<div class="card filter"><input id="uq" type="search" placeholder="Cari nama atau email" value="' + esc(f.q) + '" autocomplete="off">' +
      '<div class="fr"><span>Tampilkan</span>' + chips('uf', 'show', [['all', 'Semua'], ['online', 'Online'], ['a7', 'Aktif 7 hari'], ['idle', 'Tidak aktif 30 hari+']]) + '</div>' +
      '<div class="fr"><span>Urutan</span>' + chips('uf', 'sort', [['login', 'Login terakhir'], ['new', 'Terbaru daftar'], ['count', 'Paling sering'], ['name', 'Nama']]) + '</div></div>' +
      '<p class="cnt">' + l.length + ' dari ' + S.users.length + ' akun' + (DEMO ? ' · data contoh' : '') + '</p>';
    if (!l.length) return h + '<div class="card empty">' + (S.users.length ? 'Tidak ada akun yang cocok.' : 'Belum ada akun yang tercatat. Akun tercatat saat pengguna masuk ke DuitKu versi terbaru.') + '</div>';
    h += '<div class="tw"><table><thead><tr><th>Akun</th><th>Cara masuk</th><th>Terdaftar</th><th>Login terakhir</th><th>Status</th><th>Login</th><th>Perangkat</th></tr></thead><tbody>' + l.map(function (x) {
      var on = n - x.seen < ONLINE;
      return '<tr><td class="nm who"><b>' + esc(x.name || 'Tanpa nama') + '</b><small>' + esc(x.email || '-') + '</small></td><td data-l="Cara masuk"><span class="pill' + (x.provider === 'Google' ? ' g' : '') + '">' + esc(x.provider) + '</span></td><td data-l="Terdaftar">' + esc(fdate(x.created)) + '</td><td data-l="Login terakhir">' + esc(fdate(x.login)) + '</td><td data-l="Status"><span class="dot' + (on ? ' on' : '') + '"></span>' + (on ? 'Online' : esc(ago(x.seen))) + '</td><td class="num" data-l="Jumlah login">' + x.logins + '×</td><td data-l="Perangkat">' + esc(x.device) + '</td></tr>';
    }).join('') + '</tbody></table></div>';
    return h;
  }

  /* ---------- tampilan: masukan ---------- */
  function stars(n) { var s = ''; for (var i = 1; i <= 5; i++) s += '<span class="' + (i <= n ? 'on' : '') + '">' + SV(IC.star, 14) + '</span>'; return '<span class="stars" aria-label="Nilai ' + n + ' dari 5">' + s + '</span>'; }
  function fbFiltered() {
    var f = S.ff, q = f.q.trim().toLowerCase();
    var o = S.fb.filter(function (d) { if (f.kind !== 'all' && d.kind !== f.kind) return false; if (f.status !== 'all' && d.status !== f.status) return false; if (q) { var b = [d.name, d.email, d.text, d.survey ? [d.survey.missing, d.survey.bug, d.survey.extra].join(' ') : ''].join(' ').toLowerCase(); if (b.indexOf(q) < 0) return false; } return true; });
    o.sort(function (a, b) { return f.sort === 'low' ? (a.rating || 9) - (b.rating || 9) || b.t - a.t : f.sort === 'old' ? a.t - b.t : b.t - a.t; });
    return o;
  }
  function fbSummary() {
    var d = S.fb, rated = d.filter(function (x) { return x.rating; }), avg = rated.length ? rated.reduce(function (s, x) { return s + x.rating; }, 0) / rated.length : 0, dist = [0, 0, 0, 0, 0, 0];
    rated.forEach(function (x) { dist[Math.min(5, Math.max(1, x.rating))]++; });
    var mx = Math.max.apply(null, dist.slice(1)), sv = d.filter(function (x) { return x.survey; });
    var h = '<div class="tiles">' + [['Total masukan', d.length], ['Rata-rata nilai', rated.length ? avg.toFixed(1).replace('.', ',') + ' / 5' : '-'], ['Saran dan kritik', d.filter(function (x) { return x.kind === 'saran'; }).length], ['Kuesioner', sv.length], ['Belum dibaca', d.filter(function (x) { return x.status === 'baru'; }).length]].map(function (t) { return '<div class="tile"><small>' + t[0] + '</small><b>' + t[1] + '</b></div>'; }).join('') + '</div>';
    var qh = ''; SQ.forEach(function (q) { var c = tally(sv.filter(function (x) { return x.survey[q[0]]; }), function (x) { return x.survey[q[0]]; }); if (c.length) qh += '<div class="ex"><small>' + q[1] + '</small>' + c.slice(0, 3).map(function (k) { return '<span class="pl">' + esc(k[0]) + ' · ' + k[1] + '</span>'; }).join('') + '</div>'; });
    var used = {}; sv.forEach(function (x) { (x.survey.used || []).forEach(function (u) { used[u] = (used[u] || 0) + 1; }); }); var uk = Object.keys(used).sort(function (a, b) { return used[b] - used[a]; }).slice(0, 8);
    return h + '<div class="two eq"><div class="card"><h2>Sebaran nilai</h2>' + [5, 4, 3, 2, 1].map(function (k) { return hb(k + ' bintang', dist[k], mx, rated.length); }).join('') + '</div><div class="card"><h2>Ringkasan kuesioner</h2>' + (qh || '<p class="muted sm">Belum ada kuesioner masuk.</p>') + (uk.length ? '<div class="ex"><small>Fitur paling banyak dipakai</small>' + uk.map(function (k) { return '<span class="pl">' + esc(k) + ' · ' + used[k] + '</span>'; }).join('') + '</div>' : '') + '</div></div>';
  }
  function device(ua) { ua = ua || ''; var os = /Android/.test(ua) ? 'Android' : /iPhone|iPad/.test(ua) ? 'iOS' : /Windows/.test(ua) ? 'Windows' : /Mac OS X|Macintosh/.test(ua) ? 'macOS' : /Linux/.test(ua) ? 'Linux' : 'Perangkat'; var br = /Edg\//.test(ua) ? 'Edge' : /Firefox\//.test(ua) ? 'Firefox' : /Chrome\//.test(ua) ? 'Chrome' : /Safari\//.test(ua) ? 'Safari' : ''; return os + (br ? ' · ' + br : ''); }
  function fbItem(d) {
    var open = S.open[d.id], s = d.survey || {}, body = '';
    if (d.kind === 'saran') body = '<p style="margin:0;line-height:1.5">' + esc(d.text || '-').replace(/\n/g, '<br>') + '</p>';
    else { body = '<div class="ans">' + SQ.map(function (q) { return s[q[0]] ? '<span><small>' + q[1] + '</small><b>' + esc(s[q[0]]) + '</b></span>' : ''; }).join('') + '</div>'; if ((s.used || []).length) body += '<p class="ex"><small>Fitur dipakai</small>' + s.used.map(function (u) { return '<span class="pl">' + esc(u) + '</span>'; }).join('') + '</p>'; [['missing', 'Fitur kurang'], ['bug', 'Bug'], ['extra', 'Lainnya']].forEach(function (k) { if (s[k[0]]) body += '<p class="ex"><small>' + k[1] + '</small>' + esc(s[k[0]]) + '</p>'; }); }
    return '<article class="card fb"><div class="top2"><span class="kind' + (d.kind === 'kuesioner' ? ' k' : '') + '">' + (d.kind === 'saran' ? 'Saran' : 'Kuesioner') + '</span>' + (d.rating ? stars(d.rating) : '') + '<span class="stt ' + d.status + '">' + ST[d.status] + '</span><span class="when">' + esc(fdate(d.t)) + '</span></div>' +
      '<div class="who"><b>' + esc(d.name || 'Tanpa nama') + '</b> <small>' + esc(d.email) + (d.email ? ' · ' : '') + esc(device(d.ua)) + '</small></div><div class="body' + (open ? ' open' : '') + '">' + body + '</div>' +
      '<div class="act"><button class="btn ghost sm" data-fo="' + esc(d.id) + '">' + (open ? 'Ringkas' : 'Lihat lengkap') + '</button>' + (d.status !== 'dibaca' ? '<button class="btn ghost sm" data-fs="dibaca|' + esc(d.id) + '">Tandai dibaca</button>' : '') + (d.status !== 'selesai' ? '<button class="btn ghost sm" data-fs="selesai|' + esc(d.id) + '">Selesai</button>' : '<button class="btn ghost sm" data-fs="baru|' + esc(d.id) + '">Buka lagi</button>') +
      (d.email ? '<a class="btn ghost sm" href="mailto:' + esc(d.email) + '?subject=' + encodeURIComponent('Terima kasih atas masukanmu di DuitKu') + '">' + SV(IC.mail, 14) + ' Balas</a>' : '') + '<button class="btn ghost sm danger del" data-fd="' + esc(d.id) + '" aria-label="Hapus">' + SV(IC.trash, 14) + '</button></div></article>';
  }
  function masukan() {
    var l = fbFiltered(), f = S.ff;
    return fbSummary() + '<div class="card filter"><input id="fq" type="search" placeholder="Cari nama, email, atau isi masukan" value="' + esc(f.q) + '" autocomplete="off"><div class="fr"><span>Jenis</span>' + chips('ff', 'kind', [['all', 'Semua'], ['saran', 'Saran'], ['kuesioner', 'Kuesioner']]) + '</div><div class="fr"><span>Status</span>' + chips('ff', 'status', [['all', 'Semua'], ['baru', 'Baru'], ['dibaca', 'Dibaca'], ['selesai', 'Selesai']]) + '</div><div class="fr"><span>Urutan</span>' + chips('ff', 'sort', [['new', 'Terbaru'], ['old', 'Terlama'], ['low', 'Nilai terendah']]) + '</div></div><p class="cnt">' + l.length + ' dari ' + S.fb.length + ' masukan' + (DEMO ? ' · data contoh' : '') + '</p>' + (l.length ? l.map(fbItem).join('') : '<div class="card empty">' + (S.fb.length ? 'Tidak ada masukan yang cocok.' : 'Belum ada masukan dari pengguna.') + '</div>');
  }

  /* ---------- CSV ---------- */
  function dl(name, rows) { var out = '﻿' + rows.map(function (r) { return r.map(function (c) { c = String(c == null ? '' : c).replace(/"/g, '""'); return /[",\n;]/.test(c) ? '"' + c + '"' : c; }).join(','); }).join('\r\n'); var a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([out], { type: 'text/csv;charset=utf-8' })); a.download = name + '-' + new Date().toISOString().slice(0, 10) + '.csv'; document.body.appendChild(a); a.click(); setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 500); toast('CSV diunduh'); }
  function csv() {
    if (S.tab === 'akun') { var r = [['Nama', 'Email', 'Cara masuk', 'Terdaftar', 'Login terakhir', 'Terakhir aktif', 'Jumlah login', 'Perangkat', 'Bahasa']]; usersFiltered().forEach(function (x) { r.push([x.name, x.email, x.provider, x.created ? new Date(x.created).toISOString() : '', x.login ? new Date(x.login).toISOString() : '', x.seen ? new Date(x.seen).toISOString() : '', x.logins, x.device, x.lang]); }); dl('akun-duitku', r); }
    else { var q = [['Waktu', 'Jenis', 'Nama', 'Email', 'Nilai', 'Status', 'Saran', 'Kemudahan', 'Manfaat', 'Desain', 'Insight/AI', 'Rekomendasi', 'Fitur dipakai', 'Fitur kurang', 'Bug', 'Lainnya', 'Perangkat']]; fbFiltered().forEach(function (d) { var s = d.survey || {}; q.push([d.t ? new Date(d.t).toISOString() : '', d.kind, d.name, d.email, d.rating || '', d.status, d.text, s.ease, s.usefulness, s.design, s.ai, s.recommend, (s.used || []).join('; '), s.missing, s.bug, s.extra, d.ua]); }); dl('masukan-duitku', q); }
  }

  /* ---------- render ---------- */
  var ERR = { 'permission-denied': 'Akses ditolak oleh Firestore Rules. Pasang Rules admin (SETUP-FIREBASE.md → Admin) dan pastikan emailmu terverifikasi.', unavailable: 'Tidak ada koneksi ke Firebase. Coba lagi setelah online.', 'failed-precondition': 'Firestore meminta indeks. Buka konsol peramban (F12), klik tautan indeks, lalu muat ulang.' };
  function draw() {
    if (!DEMO && !isAdmin(user)) { root.innerHTML = loginView(); return; }
    var fe = document.activeElement && document.activeElement.id, pos = fe && document.activeElement.selectionStart;
    var unread = S.fb.filter(function (x) { return x.status === 'baru'; }).length;
    var body = S.loading && !S.loaded ? '<div class="card load"><span class="spin"></span> Memuat data...</div>' : S.err ? '<div class="card"><h2>Tidak bisa memuat data</h2><p class="muted">' + esc(ERR[S.err] || 'Terjadi kesalahan: ' + S.err) + '</p><button class="btn sm" data-a="reload">Coba lagi</button></div>' : S.tab === 'akun' ? akun() : S.tab === 'masukan' ? masukan() : ringkasan();
    var title = { ringkasan: ['Ringkasan', 'Gambaran pemakaian DuitKu.'], akun: ['Akun pengguna', 'Siapa saja yang pernah masuk ke DuitKu.'], masukan: ['Masukan', 'Nilai, saran/kritik, dan kuesioner dari pengguna.'] }[S.tab];
    root.innerHTML = '<header class="top"><div class="top-in"><div class="brand"><i>' + SV(IC.shield, 18) + '</i>DuitKu <small>Admin</small></div><nav class="tabs">' + [['ringkasan', 'Ringkasan'], ['akun', 'Akun'], ['masukan', 'Masukan']].map(function (t) { return '<button class="' + (S.tab === t[0] ? 'on' : '') + '" data-tab="' + t[0] + '">' + t[1] + (t[0] === 'masukan' && unread ? '<span class="bd">' + unread + '</span>' : '') + '</button>'; }).join('') + '</nav><div class="me"><span>' + esc(user ? user.email : 'Mode contoh') + '</span>' + (DEMO ? '' : '<button class="btn ghost sm" data-a="out">' + SV(IC.out, 14) + ' Keluar</button>') + '</div></div></header>' +
      '<main><div class="hd"><div><h1>' + title[0] + '</h1><p class="muted sm">' + title[1] + '</p></div><div class="acts"><button class="btn ghost sm" data-a="reload">' + SV(IC.refresh, 14) + ' Muat ulang</button>' + (S.tab !== 'ringkasan' ? '<button class="btn sm" data-a="csv">' + SV(IC.down, 14) + ' Ekspor CSV</button>' : '') + '</div></div>' + body + '</main>';
    if (fe) { var el = document.getElementById(fe); if (el) { el.focus(); try { el.setSelectionRange(pos, pos); } catch (e) {} } }
  }

  /* ---------- events ---------- */
  document.addEventListener('click', function (e) {
    var t = e.target.closest && e.target.closest('[data-a],[data-tab],[data-ch],[data-fo],[data-fs],[data-fd]'); if (!t) return;
    var a = t.dataset.a;
    if (a === 'google') login('google'); else if (a === 'out') { S.loaded = false; S.users = []; S.fb = []; auth.signOut(); }
    else if (a === 'reload') { S.loaded = false; S.loading = false; load(); } else if (a === 'csv') csv();
    else if (t.dataset.tab) { S.tab = t.dataset.tab; draw(); window.scrollTo(0, 0); }
    else if (t.dataset.ch) { var p = t.dataset.ch.split('|'); S[p[0]][p[1]] = p[2]; draw(); }
    else if (t.dataset.fo) { S.open[t.dataset.fo] = !S.open[t.dataset.fo]; draw(); }
    else if (t.dataset.fs) { var q = t.dataset.fs.split('|'); setStatus(q[1], q[0]); }
    else if (t.dataset.fd) delFb(t.dataset.fd);
  });
  document.addEventListener('input', function (e) { var id = e.target && e.target.id; if (id === 'uq') { S.uf.q = e.target.value; draw(); } else if (id === 'fq') { S.ff.q = e.target.value; draw(); } });
  document.addEventListener('submit', function (e) { if (e.target.dataset && e.target.dataset.f === 'login') { e.preventDefault(); var f = e.target.elements; login('mail', { email: f.email.value.trim(), pass: f.pass.value }); } });

  /* ---------- mulai ---------- */
  if (DEMO) { draw(); load(); return; }
  try { if (!window.firebase || !FB.apiKey) throw 0; if (!firebase.apps.length) firebase.initializeApp(FB); auth = firebase.auth(); db = firebase.firestore(); } catch (e) { root.innerHTML = '<div class="login"><div class="lg-card"><h1>Firebase belum aktif</h1><p class="muted">Isi firebase-config.js terlebih dahulu.</p></div></div>'; return; }
  root.innerHTML = '<div class="login"><div class="load"><span class="spin"></span> Memuat...</div></div>';
  auth.onAuthStateChanged(function (u) { user = u; S.busy = false; if (isAdmin(u)) { if (!S.loaded) load(); else draw(); clearInterval(S.iv); S.iv = setInterval(function () { if (!document.hidden && isAdmin(user) && S.tab === 'ringkasan' && !S.loading) { S.loading = false; db.collection('duitku_users').limit(3000).get().then(function (s) { S.users = s.docs.map(function (d) { return normU(d.id, d.data()); }); if (S.tab === 'ringkasan') draw(); }, function () {}); } }, 60000); } else draw(); });
})();
