(function () {
  'use strict';
  var embedded = window.MBEmbeddedV221;
  if (typeof embedded !== 'boolean') {
    try { embedded = window.self !== window.top; } catch (_) { embedded = true; }
  }
  var $ = function (id) { return document.getElementById(id); };
  var dialog = $('account-dialog'), status = $('account-status'), latest = null, view = 'account';
  var pendingConfirmation = null, returnFocus = null, rankRequest = 0;
  var comparedStates = new Set(), queuedComparison = null;
  var nicknamePrompts = new Set(), accountMenuAllowed = false;
  var callbackFailed = false;
  try {
    var callbackUrl = new URL(location.href), callbackHash = new URLSearchParams(callbackUrl.hash.slice(1));
    callbackFailed = callbackUrl.searchParams.has('error') || callbackUrl.searchParams.has('error_description') || callbackHash.has('error') || callbackHash.has('error_description');
  } catch (_) {}
  var messages = {
    not_connected: '로그인 준비 중', login_preparing: '로그인 준비 중', login_local_preview: '로그인 준비 중',
    sign_in_required: '먼저 Google로 로그인해 주세요.',
    game_not_ready: '게임을 불러온 뒤 다시 시도해 주세요.', game_unavailable: '게임을 불러온 뒤 다시 시도해 주세요.',
    review_not_supported: '검수·실험 실행에서는 클라우드 저장과 기록 등록을 사용할 수 없습니다.',
    account_changed: '로그인 계정이 바뀌었습니다. 진행을 다시 비교해 주세요.',
    operation_not_available: '작전 선택 메뉴로 돌아가 저장이 끝난 뒤 다시 시도해 주세요.',
    menu_required: '작전 선택 메뉴로 돌아가 저장이 끝난 뒤 다시 시도해 주세요.',
    game_timeout: '게임의 응답을 확인하지 못했습니다. 게임 안의 저장 안내를 확인해 주세요.',
    local_save_pending: '이 브라우저에 저장을 마칠 때까지 새로고침하지 마세요. 게임 안의 저장 재시도 후 불러온 진행 저장 확인을 눌러 주세요.',
    reload_required: '불러온 진행의 저장 확인을 마친 뒤 새로고침해 주세요.',
    save_conflict: '다른 기기의 진행이 바뀌었습니다. 내 진행 비교를 눌러 다시 선택해 주세요.',
    save_uncertain: '저장 결과를 확인하지 못했습니다. 내 진행 비교를 눌러 최신 자료를 확인한 뒤 다시 선택해 주세요.',
    nickname_required: '랭킹에 사용할 닉네임을 먼저 등록해 주세요.',
    invalid_nickname: '닉네임은 2~12자로 입력해 주세요.', nickname_taken: '이미 사용 중인 닉네임입니다. 다른 이름을 입력해 주세요.',
    nickname_already_set: '이미 닉네임을 등록했습니다. 닉네임 다시 확인을 눌러 주세요.',
    no_cloud_save: '아직 클라우드에 저장한 진행이 없습니다.',
    choose_direction: '진행이 비슷합니다. 브라우저와 클라우드 중 사용할 진행을 직접 골라 주세요.',
    comparison_changed: '진행이 바뀌었습니다. 다시 비교한 뒤 확인해 주세요.',
    local_changed: '이 브라우저의 진행이 바뀌었습니다. 다시 비교한 뒤 확인해 주세요.',
    invalid_profile: '진행 자료를 확인하지 못했습니다. 자료를 바꾸지 않았습니다.',
    profile_too_large: '클라우드에 보낼 기록이 용량 한도를 넘었습니다. 이 브라우저의 기록은 그대로 보관합니다. 다른 기기로 옮기기 전에 제작자에게 알려 주세요.',
    ineligible_result: '검수·실험 기록은 등록하지 않습니다.', invalid_result: '등록할 수 있는 승리 기록이 없습니다.',
    planet_ranking_preparing: '이 행성의 온라인 랭킹은 준비 중입니다. 개인 기록은 저장됩니다.',
    busy: '앞선 요청이 끝날 때까지 기다려 주세요.', cancelled: '취소했습니다. 진행을 바꾸지 않았습니다.',
    service_error: '요청을 마치지 못했습니다. 잠시 후 다시 시도해 주세요.',
    network_error: '연결을 확인하지 못했습니다. 잠시 후 다시 시도해 주세요.',
    score_uncertain: '승리 기록의 등록 결과를 확인하지 못했습니다. 같은 기록을 중복 전송하지 않습니다.',
    score_rejected: '이번 승리 기록을 등록하지 못했습니다.',
    score_storage_unavailable: '브라우저 저장을 사용할 수 없어 이번 승리 기록을 등록하지 못했습니다.',
    score_lock_unavailable: '중복 등록 방지 기능을 사용할 수 없어 이번 승리 기록을 등록하지 못했습니다.',
    invalid_response: '서비스 응답을 확인하지 못했습니다. 진행을 바꾸지 않았습니다.'
  };
  function tell(text, error) { status.textContent = text; status.dataset.error = error ? 'true' : 'false'; }
  function errorMessage(error, login) { return login ? '로그인 준비 중' : messages[error && error.code] || '요청을 마치지 못했습니다. 잠시 후 다시 시도해 주세요.'; }
  function planetName(planet) { return ['페룸-IV', '베르디스-II', '크리오-IX', '넥서스-오메가', '심연의 핵'][planet - 1] || '알 수 없는 행성'; }
  function scoreText(value) { var n = Number(value); return Number.isFinite(n) ? n.toLocaleString('ko-KR') + '점' : '—'; }
  function timeText(value) {
    if (value === null || value === undefined || value === '') return '—';
    var n = Number(value); if (!Number.isFinite(n) || n < 0) return '—';
    var cs = Math.round(n * 100);
    return String(Math.floor(cs / 6000)).padStart(2, '0') + ':' + String(Math.floor(cs / 100) % 60).padStart(2, '0') + '.' + String(cs % 100).padStart(2, '0');
  }
  function addRow(body, values, heading) {
    var tr = document.createElement('tr');
    values.forEach(function (value, i) {
      var cell = document.createElement(heading && i === 0 ? 'th' : 'td');
      if (heading && i === 0) cell.setAttribute('scope', 'row');
      cell.textContent = String(value); tr.appendChild(cell);
    }); body.appendChild(tr);
  }
  function progressValue(progress, key, suffix) {
    if (!progress || progress[key] === undefined) return '없음';
    if (key === 'highest') {
      var highest = Number(progress[key]);
      return highest > 0 ? planetName(Math.floor((highest - 1) / 30) + 1) + ' 작전 ' + String((highest - 1) % 30 + 1).padStart(2, '0') : '없음';
    }
    return String(progress[key]) + (suffix || '');
  }
  function showComparison(comparison) {
    $('account-comparison').hidden = !comparison;
    if (!comparison) return;
    var body = $('account-compare-rows'); body.replaceChildren();
    [['페룸-IV 완료', 'planet1Cleared', '개'], ['베르디스-II 완료', 'planet2Cleared', '개'], ['크리오-IX 완료', 'planet3Cleared', '개'], ['넥서스-오메가 완료', 'planet4Cleared', '개'], ['심연의 핵 완료', 'planet5Cleared', '개'], ['완료한 최고 작전', 'highest', ''], ['개조 단계 합계', 'upgrades', ''], ['누적 획득 크레딧', 'totalEarned', ' CR']].forEach(function (row) {
      addRow(body, [row[0], progressValue(comparison.local, row[1], row[2]), progressValue(comparison.cloud, row[1], row[2])], true);
    });
    var wording = comparison.identical ? '두 진행이 같습니다. 바꿀 내용이 없습니다.' :
      comparison.recommendation === 'upload' ? '브라우저 진행을 권장합니다. 더 많이 진행한 자료입니다.' :
      comparison.recommendation === 'download' ? '클라우드 진행을 권장합니다. 더 많이 진행한 자료입니다.' :
      '진행이 비슷합니다. 사용할 자료를 직접 골라 주세요.';
    $('account-recommendation').textContent = wording;
    $('account-sync').hidden = comparison.identical || (comparison.recommendation !== 'upload' && comparison.recommendation !== 'download');
    $('account-save').hidden = comparison.identical;
    $('account-load').hidden = comparison.identical || !comparison.cloud;
  }
  function render(s) {
    var previous = latest; latest = s;
    if (embedded) return; // A game-state update must not replace the new-tab notice.
    if (previous && (previous.signedIn !== s.signedIn || previous.nickname !== s.nickname)) $('account-nickname').value = '';
    $('account-auth').hidden = s.signedIn;
    $('account-signed').hidden = !s.signedIn;
    $('account-review').hidden = !s.review;
    $('account-session').textContent = s.nickname ? s.nickname + '님 · Google 로그인됨' : 'Google 로그인됨';
    $('account-profile-loading').hidden = !s.profileLoading;
    $('account-name-form').hidden = !!s.nickname || s.profileLoading;
    $('account-profile-name').hidden = !s.nickname;
    $('account-profile-name').textContent = s.nickname || '';
    $('account-restore-status').hidden = !s.restoring;
    var scoreMessages = { submitting: '승리 기록을 등록하고 있습니다.', submitted: '승리 기록을 등록했습니다.', already_submitted: '이미 등록한 승리 기록입니다.' };
    $('account-score-status').textContent = s.scoreStatus ? scoreMessages[s.scoreStatus] || messages[s.scoreStatus] || '승리 기록의 등록 상태를 확인하지 못했습니다.' : '로그인과 닉네임 등록 후의 승리부터 자동으로 랭킹에 반영합니다.';
    $('account-cloud-context').textContent = s.canSync && s.canImport ? '확인하기 전에는 어느 쪽도 덮어쓰지 않습니다.' : '메인 메뉴에서 계정 버튼을 눌러 진행을 비교할 수 있습니다. 확인하기 전에는 어느 쪽도 덮어쓰지 않습니다.';
    showComparison(s.comparison);
    dialog.querySelectorAll('[data-service]').forEach(function (element) {
      element.disabled = !s.enabled || s.busy ||
        (element.hasAttribute('data-auth') && !s.signedIn) ||
        (element.hasAttribute('data-game') && (!s.ready || s.review)) ||
        (element.hasAttribute('data-write') && s.review);
    });
    if (s.lastError && (!previous || previous.lastError !== s.lastError)) tell(errorMessage({code: s.lastError}), true);
    if (!s.enabled || callbackFailed) tell('로그인 준비 중');
    if (pendingConfirmation && (!s.signedIn || s.review || previous && previous.sessionEpoch !== s.sessionEpoch)) cancelConfirmation();
    scheduleNicknamePrompt(s);
    scheduleLoginComparison(s);
  }
  function needsNickname(s) { return s && s.enabled && s.signedIn && !s.nickname && !s.profileLoading && !s.review && !s.busy && !callbackFailed && s.loginGeneration !== undefined; }
  function scheduleNicknamePrompt(s) {
    var generation = s.loginGeneration;
    // Authentication callbacks may arrive during combat. Only focus the form
    // inside an account panel the player explicitly opened on the home menu.
    if (!client || !accountMenuAllowed || !dialog.open || view !== 'account' || !needsNickname(s) || nicknamePrompts.has(generation) || pendingConfirmation) return;
    nicknamePrompts.add(generation); $('account-nickname').focus();
  }
  function scheduleLoginComparison(s) {
    var generation = s.loginGeneration, revision = s.localRevision || '', key = generation + ':' + revision;
    if (!client || !accountMenuAllowed || !dialog.open || view !== 'account' || generation === undefined || !s.enabled || !s.signedIn || !s.nickname || s.profileLoading || !s.ready || !s.canSync || !s.canImport || s.review || s.busy || pendingConfirmation || callbackFailed || comparedStates.has(key) || queuedComparison === key) return;
    queuedComparison = key;
    Promise.resolve().then(async function () {
      queuedComparison = null;
      if (!accountMenuAllowed || !dialog.open || view !== 'account' || !latest.signedIn || latest.loginGeneration !== generation || (latest.localRevision || '') !== revision || !latest.canSync || !latest.canImport || latest.busy || latest.review || pendingConfirmation) return;
      comparedStates.add(key);
      var comparison = await run(client.compareCloud);
      if (!comparison || comparison.identical || !latest.signedIn || latest.loginGeneration !== generation || latest.review) return;
      if (!accountMenuAllowed || !dialog.open || view !== 'account' || !latest.canSync || !latest.canImport || pendingConfirmation || (latest.localRevision || '') !== revision) { comparedStates.delete(key); return; }
      if (comparison.recommendation === 'upload' || comparison.recommendation === 'download') {
        await run(function () { return client.syncCloud(confirmComparison); }, transferMessage).then(reloadWhenReady);
      } else tell(messages.choose_direction);
    });
  }
  var client = window.MagnetAccountClient.create({
    // Retain the local pause bridge, but never create an auth session inside a frame.
    config: embedded ? { enabled: false } : window.MagnetAccountConfig, pageUrl: location.href,
    createClient: function (url, key, options) { return window.supabase.createClient(url, key, options); }, changed: render
  });
  async function run(work, success, login) {
    tell('확인 중…');
    try { var value = await work(); if (success) tell(typeof success === 'function' ? success(value) : success); return value; }
    catch (error) { tell(errorMessage(error, login), !login && error.code !== 'cancelled'); return null; }
  }
  function cancelConfirmation() {
    if (!pendingConfirmation) return;
    var resolve = pendingConfirmation; pendingConfirmation = null;
    $('account-confirmation').hidden = true; resolve(false);
  }
  function confirmComparison(details) {
    cancelConfirmation();
    if (!accountMenuAllowed || !dialog.open || view !== 'account' || !latest.signedIn || !latest.canSync || latest.review || details.direction === 'download' && !latest.canImport) return Promise.resolve(false);
    showComparison(details.comparison);
    var download = details.direction === 'download';
    $('account-confirm-title').textContent = download ? '클라우드 진행을 불러올까요?' : '브라우저 진행을 클라우드에 저장할까요?';
    $('account-confirm-detail').textContent = download ?
      '클라우드 자료를 불러옵니다. 다른 기록을 선택하면 이 기기의 작전별 5~10위가 바뀔 수 있습니다. 기존 자료는 백업으로 남고 저장 후 새로고침합니다.' :
      '이 기기의 진행으로 클라우드를 갱신합니다. 작전별 상위 4판까지 전송하며 5~10위는 이 기기에만 남습니다.';
    $('account-confirmation').hidden = false;
    $('account-confirmation').focus();
    return new Promise(function (resolve) { pendingConfirmation = resolve; });
  }
  function reloadWhenReady(value) {
    if (value && value.readyToReload === true) { tell('불러온 진행을 저장했습니다. 새로고침합니다.'); location.reload(); }
  }
  function transferMessage(value) { return value && value.status === 'saved' ? '클라우드에 진행을 저장했습니다.' : value && value.status === 'unchanged' ? '두 진행이 같습니다. 바꿀 내용이 없습니다.' : '진행을 확인했습니다.'; }
  function setView(next) {
    if (next !== 'leaderboard' && !accountMenuAllowed) return;
    cancelConfirmation(); view = next === 'leaderboard' ? 'leaderboard' : 'account';
    $('account-page').hidden = view !== 'account'; $('account-rank-page').hidden = view !== 'leaderboard';
    $('account-title').textContent = view === 'leaderboard' ? '작전 랭킹' : '계정 · 클라우드';
    $('account-view-account').setAttribute('aria-pressed', String(view === 'account'));
    $('account-view-leaderboard').setAttribute('aria-pressed', String(view === 'leaderboard'));
  }
  function refreshOperations() {
    var selected = Number($('account-operation').value) || 1, limit = Number($('account-planet').value) === 5 ? 10 : 30;
    $('account-operation').replaceChildren();
    for (var operation = 1; operation <= limit; operation++) {
      var option = document.createElement('option'); option.value = operation; option.textContent = '작전 ' + String(operation).padStart(2, '0'); $('account-operation').appendChild(option);
    }
    $('account-operation').value = String(Math.min(selected, limit));
  }
  async function loadRanking() {
    refreshOperations();
    var request = ++rankRequest, operation = Number($('account-operation').value), planet = Number($('account-planet').value);
    $('account-rank-rows').replaceChildren();
    $('account-rank-caption').textContent = planetName(planet) + ' 작전 ' + String(operation).padStart(2, '0') + ' · 상위 50명';
    if (planet > 1 && latest.planetRankingEnabled !== true) {
      tell(planetName(planet) + ' 온라인 랭킹은 준비 중입니다. 개인 기록은 저장됩니다.'); return;
    }
    var rows = await run(function () { return client.leaderboard(operation, planet); });
    if (request !== rankRequest || operation !== Number($('account-operation').value) || planet !== Number($('account-planet').value) || !rows) return;
    rows.slice(0, 50).forEach(function (row, index) { addRow($('account-rank-rows'), [(index + 1) + '위', row.nickname, scoreText(row.best_score), timeText(row.best_time)], false); });
    tell(rows.length ? '랭킹을 불러왔습니다.' : '아직 등록된 기록이 없습니다.');
  }
  function showTabNoticeV221(login) {
    var url = 'https://lazybones-89.github.io/magnet-breaker/';
    $('account-context').textContent = '이 화면에서는 이 기기에만 저장됩니다.';
    $('account-rank-page').hidden = true;
    tell(login ? '로그인은 새 탭에서 진행됩니다.\n새 탭이 열리지 않으면 아래 주소를 눌러 주세요.\n' :
      '랭킹은 새 탭에서 확인할 수 있어요.\n');
    // noopener may return null on success. Keep a usable URL in either case.
    var link = document.createElement('a');
    link.id = 'account-tab-link-v221';
    link.href = link.textContent = url;
    link.target = '_blank'; link.rel = 'noopener';
    link.style.overflowWrap = 'anywhere';
    status.appendChild(link);
    if (login) {
      try { window.open(url, '_blank', 'noopener'); } catch (_) { /* The URL remains visible. */ }
    }
  }
  async function open(next, alreadyPaused) {
    if (next === 'privacy') { window.open('https://lazybones-89.github.io/magnet-breaker/privacy.html', '_blank', 'noopener'); return; }
    if (next !== 'leaderboard' && !accountMenuAllowed) { tell('계정은 메인 메뉴의 계정 버튼에서 열 수 있습니다.'); return; }
    if (!dialog.open) { returnFocus = document.activeElement; dialog.showModal(); }
    setView(next);
    if (embedded) {
      // Open synchronously during the click; awaiting Unity first loses user activation.
      showTabNoticeV221(view === 'account');
      if (latest && latest.ready && !alreadyPaused) {
        try { await client.pauseForAccount(); } catch (_) { /* Keep the local-only notice. */ }
      }
      return;
    }
    tell(latest && latest.enabled && !callbackFailed ? '로그인 없이도 플레이할 수 있습니다.' : '로그인 준비 중');
    if (latest && latest.ready && !alreadyPaused) {
      try { await client.pauseForAccount(); $('account-context').textContent = '게임으로 돌아간 뒤 직접 계속할 수 있습니다.'; }
      catch (_) { $('account-context').textContent = '게임의 일시정지 상태를 확인해 주세요. 창을 닫아도 자동으로 재개하지 않습니다.'; }
    }
    if (view === 'account' && dialog.open && accountMenuAllowed && latest) { scheduleNicknamePrompt(latest); scheduleLoginComparison(latest); }
    if (view === 'leaderboard' && dialog.open && latest.enabled) {
      $('account-planet').value = String(latest.planet >= 1 && latest.planet <= 5 ? latest.planet : 1);
      await loadRanking();
    }
  }
  window.MagnetAccount = {
    receive: client.receive, attachGame: function (instance, details) {
      client.attachGame(instance, details);
      if (dialog.open) client.pauseForAccount().catch(function () { $('account-context').textContent = '게임의 일시정지 상태를 확인해 주세요.'; });
    }, open: open,
    onGameState: function (state) {
      accountMenuAllowed = !!state && state.accountMenuAllowed === true;
      $('account-button').disabled = $('account-view-account').disabled = !accountMenuAllowed;
      // A confirmed download locks game navigation while IndexedDB finishes.
      // Keep its already-open status/retry controls, without granting a new open.
      if (!accountMenuAllowed && dialog.open && view === 'account' && !(latest && latest.restoring)) { cancelConfirmation(); dialog.close(); }
      return client.onGameState(state);
    }, onVictory: client.onVictory,
    isOpen: function () { return dialog.open; },
    identityState: function () { return latest && latest.signedIn ? (latest.nickname ? 2 : 1) : 0; },
    loginFromResult: function () {
      if (!accountMenuAllowed) { tell('메인 메뉴의 계정 버튼에서 로그인해 주세요.'); return; }
      open('account', true);
      if (embedded) return;
      if (!latest || !latest.signedIn) $('account-google').click();
      else if (needsNickname(latest)) $('account-nickname').focus();
    }
  };
  $('account-button').addEventListener('click', function () { open('account'); });
  $('leaderboard-button').addEventListener('click', function () { open('leaderboard'); });
  $('privacy-link').addEventListener('click', function () { if (latest && latest.ready) client.pauseForAccount().catch(function () {}); });
  $('account-close').addEventListener('click', function () { cancelConfirmation(); dialog.close(); });
  $('account-guest').addEventListener('click', function () { dialog.close(); });
  dialog.addEventListener('cancel', cancelConfirmation);
  dialog.addEventListener('close', function () { cancelConfirmation(); if (returnFocus && returnFocus.focus) returnFocus.focus(); });
  $('account-view-account').addEventListener('click', function () { if (accountMenuAllowed) open('account', true); });
  $('account-view-leaderboard').addEventListener('click', function () {
    if (embedded) return open('leaderboard', true);
    setView('leaderboard'); if (latest.enabled) loadRanking();
  });
  $('account-google').addEventListener('click', function () {
    if (embedded) return open('account', true);
    run(client.signInWithGoogle, 'Google 로그인 화면으로 이동합니다.', true);
  });
  $('account-signout').addEventListener('click', function () { cancelConfirmation(); run(client.signOut, '로그아웃했습니다. 이 브라우저의 진행은 남아 있습니다.'); });
  $('account-name-form').addEventListener('submit', function (event) {
    event.preventDefault(); var name = $('account-nickname').value.trim();
    if (Array.from(name).length < 2 || Array.from(name).length > 12) { tell(messages.invalid_nickname, true); return; }
    run(function () { return client.setNickname(name); }, '닉네임을 등록했습니다. 다음 승리부터 랭킹에 반영합니다.');
  });
  $('account-profile-refresh').addEventListener('click', function () { run(client.refreshProfile, '닉네임을 확인했습니다.'); });
  $('account-cloud-refresh').addEventListener('click', function () { run(client.compareCloud, '진행을 비교했습니다. 사용할 자료를 골라 주세요.'); });
  $('account-save').addEventListener('click', function () { run(function () { return client.saveCloud(confirmComparison); }, transferMessage).then(reloadWhenReady); });
  $('account-load').addEventListener('click', function () { run(function () { return client.loadCloud(confirmComparison); }).then(reloadWhenReady); });
  $('account-sync').addEventListener('click', function () { run(function () { return client.syncCloud(confirmComparison); }, transferMessage).then(reloadWhenReady); });
  $('account-restore-status').addEventListener('click', function () { run(client.restoreStatus).then(reloadWhenReady); });
  $('account-confirm-yes').addEventListener('click', function () {
    if (!pendingConfirmation) return; var resolve = pendingConfirmation; pendingConfirmation = null;
    $('account-confirmation').hidden = true; resolve(true);
  });
  $('account-confirm-no').addEventListener('click', cancelConfirmation);
  $('account-operation').addEventListener('change', loadRanking);
  $('account-planet').addEventListener('change', loadRanking);
  $('account-leaderboard').addEventListener('click', loadRanking);
  refreshOperations();
  $('account-button').disabled = $('account-view-account').disabled = true;
  if (embedded) {
    $('account-auth').querySelector('.account-note').hidden = true;
    dialog.querySelectorAll('[data-service]').forEach(function (element) {
      element.disabled = element.id !== 'account-google';
    });
  } else {
    client.init().then(function () { render(client.state()); }).catch(function () { tell('로그인 준비 중'); });
  }
  render(client.state());
})();
