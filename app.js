/**
 * 公務車登記系統 - PWA 前端
 * 呼叫 Apps Script 的 Code_API.gs (doPost JSON API)，資料來源與網頁版完全相同。
 *
 * 部署新的 Apps Script 專案、拿到新的網址時，只要改這裡的 API_URL 即可，
 * 不需要動其他任何檔案。
 */
var API_URL = 'https://script.google.com/macros/s/AKfycby7v38glklMUQ2VFg_d9fIK8l_U3J1DlTMMtFnBYdbJ7KCqp_Wnh_YOiOT0QI965o2J3Q/exec';

var currentPlate = null;
var currentRegion = null;
var carsCache = [];

/**
 * 呼叫後端 API。用 text/plain 當 Content-Type，避免瀏覽器送出 CORS 預檢請求
 * (Apps Script 沒辦法處理 OPTIONS 預檢，一定要避開預檢才能跨網域呼叫成功)。
 */
function callApi(action, params) {
  return fetch(API_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'text/plain;charset=utf-8' },
    body: JSON.stringify({ action: action, params: params || [] })
  })
    .then(function (res) {
      if (!res.ok) throw new Error('網路錯誤 (HTTP ' + res.status + ')');
      return res.json();
    })
    .then(function (result) {
      if (!result.ok) throw new Error(result.error || '未知錯誤');
      return result.data;
    });
}

function setLoading(show) {
  document.getElementById('loading').style.display = show ? 'block' : 'none';
}

function loadCars() {
  setLoading(true);
  callApi('getCarStatus', [])
    .then(function (cars) {
      setLoading(false);
      carsCache = cars;
      if (currentRegion) {
        renderCarGrid(currentRegion);
      } else {
        showRegionList();
      }
    })
    .catch(function (err) {
      setLoading(false);
      showToast('載入失敗：' + err.message);
    });
}

function showRegionList() {
  currentRegion = null;
  document.getElementById('backBtn').style.display = 'none';
  document.getElementById('headerTitle').innerText = '公務車登記系統';
  document.getElementById('carGrid').style.display = 'none';
  document.getElementById('regionGrid').style.display = 'grid';

  var regions = {};
  carsCache.forEach(function (c) {
    regions[c.region] = (regions[c.region] || 0) + 1;
  });
  var names = Object.keys(regions);

  document.getElementById('countText').innerText = '共 ' + names.length + ' 個區域';
  var empty = document.getElementById('empty');
  var grid = document.getElementById('regionGrid');
  grid.innerHTML = '';

  if (carsCache.length === 0) {
    empty.style.display = 'block';
    return;
  }
  empty.style.display = 'none';

  names.forEach(function (name) {
    var card = document.createElement('button');
    card.className = 'card region';
    card.innerHTML = '<div class="region-name">' + escapeHtml(name) + '</div>' +
      '<div class="detail">' + regions[name] + ' 台車</div>';
    card.onclick = function () { renderCarGrid(name); };
    grid.appendChild(card);
  });
}

function renderCarGrid(region) {
  currentRegion = region;
  document.getElementById('backBtn').style.display = 'block';
  document.getElementById('headerTitle').innerText = region;
  document.getElementById('regionGrid').style.display = 'none';
  document.getElementById('carGrid').style.display = 'grid';

  var cars = carsCache.filter(function (c) { return c.region === region; });
  var grid = document.getElementById('carGrid');
  var empty = document.getElementById('empty');
  grid.innerHTML = '';
  document.getElementById('countText').innerText = '共 ' + cars.length + ' 台車';

  if (cars.length === 0) {
    empty.style.display = 'block';
    return;
  }
  empty.style.display = 'none';

  cars.forEach(function (c) {
    var card = document.createElement('button');
    card.className = 'card ' + (c.status === '使用中' ? 'inuse' : 'available');
    var html = '<div class="plate">' + escapeHtml(c.plate) + '</div>';
    html += '<div class="status-label">' + (c.status === '使用中' ? '● 使用中' : '○ 可使用') + '</div>';
    if (c.status === '使用中') {
      html += '<div class="detail">' + escapeHtml(c.driver) + '<br>' + escapeHtml(c.startTime) + ' 出車</div>';
    } else {
      html += '<div class="detail">點擊登記上車</div>';
    }
    html += buildWarnTags(c);
    card.innerHTML = html;
    card.onclick = function () { openCar(c); };
    grid.appendChild(card);
  });
}

function buildWarnTags(c) {
  var tags = '';
  if (c.maintOverdue) {
    tags += '<div class="warn-tag danger">⚠ 已達保養里程</div>';
  } else if (c.maintDue) {
    tags += '<div class="warn-tag warn">⚠ 還有 ' + c.kmToMaint + ' 公里到保養里程</div>';
  }
  if (c.inspectOverdue) {
    tags += '<div class="warn-tag danger">⚠ 驗車已逾期</div>';
  } else if (c.inspectDue) {
    tags += '<div class="warn-tag warn">⚠ 驗車即將到期</div>';
  }
  if (c.customNote) {
    tags += '<div class="warn-tag info">⚠ ' + escapeHtml(c.customNote) + '</div>';
  }
  return tags;
}

function buildWarnMessages(c) {
  var msgs = [];
  var danger = false;
  if (c.maintOverdue) {
    msgs.push('本車目前里程 ' + c.currentMileage + ' 公里，已達到下次保養里程（' + c.nextMaintMileage + ' 公里），請儘快安排保養。');
    danger = true;
  } else if (c.maintDue) {
    msgs.push('本車目前里程 ' + c.currentMileage + ' 公里，還有 ' + c.kmToMaint + ' 公里就到下次保養里程（' + c.nextMaintMileage + ' 公里），請提前安排保養。');
  }
  if (c.inspectOverdue) {
    msgs.push('本車驗車已逾期（到期日：' + c.inspectionDateText + '），請盡速辦理驗車。');
    danger = true;
  } else if (c.inspectDue) {
    msgs.push('本車驗車即將到期（到期日：' + c.inspectionDateText + '），請安排時間辦理驗車。');
  }
  if (c.customNote) {
    msgs.push(c.customNote);
  }
  return { msgs: msgs, danger: danger };
}

function showWarnBox(boxId, c) {
  var box = document.getElementById(boxId);
  var info = buildWarnMessages(c);
  if (info.msgs.length === 0) {
    box.style.display = 'none';
    box.classList.remove('danger');
    box.innerHTML = '';
    return;
  }
  box.style.display = 'block';
  box.classList.toggle('danger', info.danger);
  box.innerHTML = info.msgs.map(function (m) { return '提醒：' + escapeHtml(m); }).join('<br>');
}

function openCar(car) {
  currentPlate = car.plate;
  if (car.status === '使用中') {
    document.getElementById('endTitle').innerText = car.plate + ' 回車登記';
    document.getElementById('endSub').innerText = '駕駛：' + car.driver + '　上車里程：' + car.startMileage;
    document.getElementById('endMileage').value = '';
    document.getElementById('fuelCost').value = '';
    document.getElementById('parkingFee').value = '';
    document.getElementById('companion').value = '';
    document.getElementById('note').value = '';
    document.getElementById('endErr').style.display = 'none';
    showWarnBox('endWarnBox', car);
    showModal('endOverlay');
  } else {
    document.getElementById('startTitle').innerText = car.plate + ' 上車登記';
    document.getElementById('startDriver').value = '';
    document.getElementById('startDest').value = '';
    document.getElementById('startMileage').value = '';
    document.getElementById('startErr').style.display = 'none';
    showWarnBox('startWarnBox', car);
    showModal('startOverlay');
  }
}

function showModal(id) {
  document.getElementById(id).classList.add('show');
}
function closeModal(id) {
  document.getElementById(id).classList.remove('show');
}

function submitStart() {
  var driver = document.getElementById('startDriver').value.trim();
  var dest = document.getElementById('startDest').value.trim();
  var mileage = document.getElementById('startMileage').value;
  var err = document.getElementById('startErr');
  err.style.display = 'none';

  callApi('startUse', [currentPlate, driver, dest, mileage])
    .then(function () {
      closeModal('startOverlay');
      showToast('上車登記完成');
      loadCars();
    })
    .catch(function (e) {
      err.innerText = e.message;
      err.style.display = 'block';
    });
}

function submitEnd() {
  var mileage = document.getElementById('endMileage').value;
  var fuel = document.getElementById('fuelCost').value;
  var parking = document.getElementById('parkingFee').value;
  var companion = document.getElementById('companion').value.trim();
  var note = document.getElementById('note').value.trim();
  var err = document.getElementById('endErr');
  err.style.display = 'none';

  callApi('endUse', [currentPlate, mileage, fuel, parking, companion, note])
    .then(function (res) {
      closeModal('endOverlay');
      showToast('回車登記完成，本次行駛 ' + res.distance + ' 公里');
      loadCars();
    })
    .catch(function (e) {
      err.innerText = e.message;
      err.style.display = 'block';
    });
}

function showToast(msg) {
  var t = document.getElementById('toast');
  t.innerText = msg;
  t.classList.add('show');
  setTimeout(function () { t.classList.remove('show'); }, 2500);
}

function escapeHtml(str) {
  if (str === null || str === undefined) return '';
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

/* 離線狀態提示 */
function updateOnlineStatus() {
  document.getElementById('offlineBar').classList.toggle('show', !navigator.onLine);
}
window.addEventListener('online', updateOnlineStatus);
window.addEventListener('offline', updateOnlineStatus);
updateOnlineStatus();

/* 註冊 Service Worker，讓網頁殼可以離線開啟(資料本身仍需要連線才能更新) */
if ('serviceWorker' in navigator) {
  window.addEventListener('load', function () {
    navigator.serviceWorker.register('service-worker.js').catch(function (err) {
      console.warn('Service worker 註冊失敗：', err);
    });
  });
}

loadCars();
