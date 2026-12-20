// ===== ゲームの状態 =====
let exp = 3;
let bossHP = 100;
let partyHP = 100;
let selectedPlayers = [];      // プレイヤー選択画面で選んだ人(名前)
let backTo = "mission";        // 1 EXP Get!! のあとに戻る画面
let queue = [];                // 結果画面で「つぎへ」を押したときに順番に起きること
const missions = [
  { title: "学食の新メニューを食べる", done: false },
  { title: "図書館で本を1冊借りる", done: false },
];

// ===== 画面を切り替える =====
function go(id) {
  document.querySelectorAll(".screen").forEach(s => s.classList.remove("active"));
  document.getElementById(id).classList.add("active");
  document.querySelectorAll(".exp-pill").forEach(p => p.textContent = exp + " EXP");
  if (id === "mission") drawMissions();
  if (id === "list") drawPlayerList();
  if (id === "map") startWalking();   // 地図を開いたら歩きはじめる(続きから)
  else walking = false;               // ほかの画面では止まる
}

// EXPを1もらって「1 EXP Get!!」画面へ
function reward(back) {
  exp += 1;
  backTo = back;
  go("exp-get");
}

// ===== ボタンを押したとき =====
document.addEventListener("click", e => {
  const btn = e.target.closest("button");
  if (!btn) return;

  if (btn.dataset.go) go(btn.dataset.go);          // data-go="画面ID" → 画面移動

  if (btn.dataset.player) {                        // プレイヤーを選ぶ(もう一度押すと外れる。何人でも選べる)
    const name = btn.dataset.player;
    if (selectedPlayers.includes(name)) selectedPlayers = selectedPlayers.filter(n => n !== name);
    else selectedPlayers.push(name);
    drawPlayerList();
  }

  switch (btn.dataset.action) {
    case "reward": reward(btn.dataset.back); break;
    case "back": go(backTo); break;
    case "join": if (selectedPlayers.length > 0) go("boss"); break; // だれも選んでいないときは何もしない
    case "start-battle": startBattle(); break;
    case "attack": attack(); break;
    case "heal": {
      const h = Math.min(25, 100 - partyHP);
      partyHP += h;
      drawHP();
      setMessage(`仲間とスマホを重ねた！<br>HPが ${h} 回復`);
      go("result");
      break;
    }
    case "next":
      if (queue.length) queue.shift()();
      else go("turn");
      break;
  }
});

// ===== プレイヤー選択 =====
function drawPlayerList() {
  document.querySelectorAll(".player").forEach(p =>
    p.classList.toggle("selected", selectedPlayers.includes(p.dataset.player)));
  document.querySelector(".join-btn").classList.toggle("disabled", selectedPlayers.length === 0);
}

// ===== ミッションの巻物 =====
const SLOTS = [ // 巻物を置く場所(%)
  { left: 14.5, top: 11.9, width: 29.5, height: 13.4 },
  { left: 56.4, top: 12.2, width: 29.5, height: 13.3 },
  { left: 11.9, top: 31.1, width: 30.6, height: 13.7 },
  { left: 54.2, top: 31.1, width: 30.6, height: 13.7 },
];
let adding = false;

function place(el, slot) {
  for (const k in slot) el.style[k] = slot[k] + "%";
}

function drawMissions() {
  const box = document.getElementById("mission-list");
  box.innerHTML = "";
  const n = missions.length;

  // 3つ目以降を置くときは、画像の「＋」を灰色でかくす
  if (n >= 3 || adding) {
    [2, 3].forEach(i => { const c = document.createElement("div"); c.className = "cover"; place(c, SLOTS[i]); box.appendChild(c); });
  }

  missions.forEach((m, i) => {
    const b = document.createElement("button");
    b.className = "scroll" + (m.done ? " done" : "");
    b.textContent = m.title;
    if (i >= 2) b.style.backgroundImage = "url(images/scroll.png)"; // 1・2つ目は画像にもともと描いてある
    place(b, SLOTS[i]);
    b.onclick = () => { if (!m.done) { m.done = true; reward("mission"); } };
    box.appendChild(b);
  });

  if (n >= 4) return; // 置ける場所は4つまで

  const plus = document.createElement("button");
  plus.className = "scroll";
  place(plus, SLOTS[n]);
  box.appendChild(plus);

  if (adding) { // 入力中
    plus.style.backgroundImage = "url(images/scroll.png)";
    plus.innerHTML = '<input id="mission-input" maxlength="20" placeholder="ミッション名">';
    const input = document.getElementById("mission-input");
    setTimeout(() => input.focus(), 30);
    let finished = false;
    const finish = () => {
      if (finished) return;
      finished = true;
      adding = false;
      if (input.value.trim()) missions.push({ title: input.value.trim(), done: false });
      drawMissions();
    };
    input.onkeydown = e => { if (e.key === "Enter") finish(); };
    input.onblur = finish;
    return;
  }

  if (n >= 3) plus.style.backgroundImage = "url(images/plus.png)"; // 3つ目のときは画像の＋をそのまま使う
  plus.setAttribute("aria-label", "ミッションを追加");
  plus.onclick = () => { adding = true; drawMissions(); };
}

// ===== バトル =====
// 3人の仲間。order[0] が大きい丸(今攻撃する人)、order[1] が次、order[2] がその次
const MEMBERS = [
  { name: "まこと", img: "images/cat.png" },
  { name: "たけし", img: "images/penguin.png" },
  { name: "ひかる", img: "images/octopus.png" },
];
let order = [0, 1, 2];   // パーティの並び(選んだ人だけが入る)
let attacks = 0;      // このラウンドで攻撃した人数
let busy = false;     // 演出中は連打できないようにする

// 丸の位置と大きさ(%)。0=大(今の人) 1=中(次の人) 2=小
const AVATAR_SLOTS = {
  "turn-avatars": [
    { left: 40.4, top: 71.8, size: 23.5 },
    { left: 23.1, top: 66.8, size: 11.6 },
    { left: 8.2,  top: 76.1, size: 9.8 },
  ],
  "result-avatars": [
    { left: 40.4, top: 73.1, size: 23.5 },
    { left: 23.1, top: 68.2, size: 11.6 },
    { left: 8.2,  top: 77.4, size: 9.8 },
  ],
};

// アイコンを作る(最初に1回)
for (const id in AVATAR_SLOTS) {
  const box = document.getElementById(id);
  MEMBERS.forEach((m, i) => {
    const a = document.createElement("span");
    a.className = "avatar";
    a.dataset.member = i;
    a.style.backgroundImage = `url(${m.img})`;
    box.appendChild(a);
  });
}

// order に合わせてアイコンを動かす
function drawAvatars() {
  for (const id in AVATAR_SLOTS) {
    // パーティにいない人のアイコンはかくす
    document.querySelectorAll(`#${id} .avatar`).forEach(a =>
      a.style.display = order.includes(+a.dataset.member) ? "" : "none");
    order.forEach((member, slot) => {
      const a = document.querySelector(`#${id} [data-member="${member}"]`);
      const p = AVATAR_SLOTS[id][slot];
      a.style.left = p.left + "%";
      a.style.top = p.top + "%";
      a.style.width = p.size + "%";
      a.classList.toggle("big", slot === 0);
    });
  }
}

let mp = 100; // 自分のMP(使い道が決まったらここを減らす)

function drawHP() {
  const values = { boss: bossHP, hp: partyHP, mp: mp };
  document.querySelectorAll(".gauge").forEach(g => {
    const v = values[g.dataset.k];
    g.querySelector(".fill").style.width = v + "%";
    g.querySelector(".lag").style.width = v + "%";   // 白い部分は少し遅れて縮む
    g.querySelector(".num").textContent = v + " / 100";
    if (g.dataset.k !== "mp") {
      g.classList.toggle("warn", v <= 50 && v > 30);  // 50%以下で黄色
      g.classList.toggle("danger", v <= 30);          // 30%以下で赤
    }
  });
  // 自分のHPがピンチのときは画面のふちを赤く
  document.getElementById("turn").classList.toggle("pinch", partyHP <= 30);
}

// 結果画面のメッセージ。type に "win" / "lose" を入れると大きな文字になる
function setMessage(html, type) {
  const m = document.getElementById("message");
  m.innerHTML = html;
  m.className = "message" + (type ? " big " + type : "");
}

// スマホを振動させる(対応している端末だけ。iPhoneのSafariは非対応)
function vibrate(pattern) {
  if (navigator.vibrate) navigator.vibrate(pattern);
}

function popDamage(screenId, text, sub, cls) {
  const d = document.createElement("span");
  d.className = "damage" + (cls ? " " + cls : "");
  d.innerHTML = text + (sub ? `<small>${sub}</small>` : "");
  document.getElementById(screenId).appendChild(d);
  setTimeout(() => d.remove(), 1100);
}

function replay(el, cls) { // アニメーションをもう一度再生する
  el.classList.remove(cls);
  void el.offsetWidth;
  el.classList.add(cls);
}

function startBattle() {
  bossHP = 100;
  partyHP = 100;
  // 選んだ人だけでパーティを組む(まこと → たけし → ひかる の順)
  order = MEMBERS.map((m, i) => i).filter(i => selectedPlayers.includes(MEMBERS[i].name));
  // 人数に合った背景(矢印の数がちがう)にする
  document.getElementById("turn-bg").src = `images/turn-bg-${order.length}.png`;
  document.getElementById("result-bg").src = `images/result-base-${order.length}.png`;
  attacks = 0;
  busy = false;
  drawHP();
  drawAvatars();
  go("turn");
}

// 画面を押したとき = 剣を振るモーションをしたとき
const MOTIONS = ["ななめ斬り！", "たて斬り！", "よこ斬り！"];
function attack() {
  if (busy) return;
  busy = true;

  const member = MEMBERS[order[0]];
  const dmg = 8 + Math.floor(Math.random() * 10);
  bossHP = Math.max(0, bossHP - dmg);
  drawHP();
  vibrate(120);
  const motion = Math.floor(Math.random() * 3);
  replay(document.querySelector(`#turn-avatars [data-member="${order[0]}"]`), "hit");
  const golem = document.querySelector(".golem-wrap");
  replay(golem, "hit");
  setTimeout(() => golem.classList.remove("hit"), 500); // ゆらゆら(待機)の動きに戻す
  slashEffect(motion);
  popDamage("turn", dmg, member.name + "の" + MOTIONS[motion]);

  if (bossHP <= 0) { // たおした
    setTimeout(() => {
      setMessage("WIN!!!", "win");
      queue = [() => { selectedPlayers = []; reward("list"); }]; // 勝ったら選択をリセットしてEXPへ
      go("result");
      vibrate([80, 60, 80, 60, 250]);
      busy = false;
    }, 1000);
    return;
  }

  // 次の人へ(矢印の向きに入れ替え)
  setTimeout(() => {
    order.push(order.shift());
    drawAvatars();
    attacks += 1;
    if (attacks < order.length) { busy = false; return; }

    // パーティ全員が攻撃し終わったらゴーレムの攻撃
    setTimeout(golemAttack, 700);
  }, 600);
}

// 斬った向きに白い線を出す(0=ななめ 1=たて 2=よこ)
function slashEffect(motion) {
  const angle = [-35, 80, 0][motion] + (Math.random() * 16 - 8);
  const line = document.createElement("i");
  line.className = "slash";
  line.style.setProperty("--r", angle + "deg");
  document.querySelector(".golem-wrap").appendChild(line);
  setTimeout(() => line.remove(), 450);
}

function golemAttack() {
  attacks = 0;
  const d = 14 + Math.floor(Math.random() * 9);
  partyHP = Math.max(0, partyHP - d);
  drawHP();
  setMessage(`クリスタルゴーレムの攻撃！<br>パーティに ${d} のダメージ`);
  go("result");
  popDamage("result", d, null, "to-party");
  vibrate([200, 80, 200]);
  replay(document.getElementById("result"), "shake");
  replay(document.querySelector("#result .red-flash"), "on");
  busy = false;

  if (partyHP <= 0) {
    // 全滅 → LOSE
    queue = [() => {
      setMessage("LOSE...", "lose");
      vibrate(600);
      queue = [() => { selectedPlayers = []; go("list"); }]; // 負けたらEXPなしで一覧へ
    }];
  } else {
    queue = [];
  }
}

// ===== 地図:道を歩く → 秘密のスポット =====
// 赤い道の曲がり角(map.png のピクセル座標)。スタート(青い点)→ 目的地(ピン)
const ROUTE = [[299, 886], [299, 810], [103, 810], [103, 325], [325, 325], [325, 300]];
const SECRET_AT = 0.45;   // 道のりの45%地点(左の回り道の途中)に秘密のスポット
const WALK_SPEED = 120;   // 1秒に進む距離(ピクセル)

// 道の全長を計算しておく
const segLen = ROUTE.slice(1).map((p, i) => Math.hypot(p[0] - ROUTE[i][0], p[1] - ROUTE[i][1]));
const totalLen = segLen.reduce((a, b) => a + b, 0);

let walked = 0;           // 歩いた距離
let secretFound = false;
let walking = false;
let lastTime = 0;

// 歩いた距離から点の位置を出す
function pointAt(d) {
  for (let i = 0; i < segLen.length; i++) {
    if (d <= segLen[i]) {
      const t = d / segLen[i], [x0, y0] = ROUTE[i], [x1, y1] = ROUTE[i + 1];
      return [x0 + (x1 - x0) * t, y0 + (y1 - y0) * t];
    }
    d -= segLen[i];
  }
  return ROUTE[ROUTE.length - 1];
}

function drawWalker() {
  const [x, y] = pointAt(walked);
  const w = document.getElementById("walker");
  w.style.left = (x / 553 * 100) + "%";
  w.style.top = (y / 1063 * 100) + "%";
}

function walkStep(now) {
  if (!walking) return;
  walked = Math.min(totalLen, walked + WALK_SPEED * (now - lastTime) / 1000);
  lastTime = now;
  drawWalker();

  // 秘密のスポットに着いた → 振動して横向きの画面へ
  if (!secretFound && walked >= totalLen * SECRET_AT) {
    secretFound = true;
    walking = false;
    go("sword");
    vibrate([300, 150, 300, 150, 300]);
    replay(document.getElementById("sword"), "shake");
    return;
  }
  if (walked >= totalLen) { walking = false; return; } // 目的地に着いたら止まる
  requestAnimationFrame(walkStep);
}

function startWalking() {
  if (walked >= totalLen) { walked = 0; secretFound = false; } // 着いたあとにもう一度開いたら最初から
  drawWalker();
  walking = true;
  lastTime = performance.now();
  requestAnimationFrame(walkStep);
}

// ===== 最初の画面 =====
drawHP();
drawAvatars();
go("mission");
