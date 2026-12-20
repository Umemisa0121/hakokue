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
  if (id !== "mission") modal.hidden = true;
  if (id === "list") drawPlayerList();
  if (id === "map") startWalking();   // 地図を開いたら歩きはじめる(続きから)
  else walking = false;               // ほかの画面では止まる
}

// EXPを1もらって「1 EXP Get!!」画面へ
function reward(back, fromBattle) {
  exp += 1;
  backTo = back;
  // 背景:ふだんは地図、バトルに勝ったときはバトル画面
  document.getElementById("exp-get").classList.toggle("battle", !!fromBattle);
  document.getElementById("exp-bg").src = fromBattle ? document.getElementById("turn-bg").src : "images/map.png";
  document.getElementById("exp-golem").hidden = !fromBattle;
  document.getElementById("exp-over").src = fromBattle ? "images/exp-card.png" : "images/exp-get-over.png";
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
        case "tap-act": if (!busy) act(nextAction()); break; // 演出中のタップは無視(台本が飛ばないように)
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
  const none = selectedPlayers.length === 0;
  document.querySelector(".join-btn").classList.toggle("disabled", none);
  document.getElementById("join-gray").style.display = none ? "" : "none"; // だれも選んでいないときだけ灰色
}

// ===== ミッションの巻物 =====
// 巻物を置く場所(%)。2列 × 3段、最後の1つは「＋」
const SLOTS = [];
[10, 31.5, 53].forEach(top => [6, 52].forEach(left => SLOTS.push({ left, top, width: 42, height: 19 })));

function place(el, slot) {
  for (const k in slot) el.style[k] = slot[k] + "%";
}

let justAdded = -1; // 追加したばかりの巻物(開くアニメーション用)

function drawMissions() {
  const box = document.getElementById("mission-list");
  box.innerHTML = "";

  missions.forEach((m, i) => {
    const b = document.createElement("button");
    b.className = "scroll big" + (i === justAdded ? " new" : "");
    const t = document.createElement("span");  // 文字は span に入れて、紙の部分に置く
    t.className = "t";
    t.textContent = m.title;
    b.appendChild(t);
    place(b, SLOTS[i]);
    b.onclick = () => openMissionForm(i);   // 押すと編集
    box.appendChild(b);
  });
  justAdded = -1;

  if (missions.length >= SLOTS.length) return; // 置ける場所がいっぱいなら＋は出さない
  const plus = document.createElement("button");
  plus.className = "scroll big plus-card";
  place(plus, SLOTS[missions.length]);
  plus.setAttribute("aria-label", "ミッションを追加");
  plus.onclick = () => openMissionForm(-1);
  box.appendChild(plus);
}

// ===== ミッション登録・編集の巻物 =====
const modal = document.getElementById("mission-modal");
const missionText = document.getElementById("mission-text");
let editing = -1; // 編集中のミッションの番号(-1 なら新しく登録)

function openMissionForm(index) {
  editing = index;
  missionText.value = index >= 0 ? missions[index].title : "";
  document.getElementById("mission-submit").textContent = index >= 0 ? "保存" : "登録";
  modal.hidden = false;
  setTimeout(() => missionText.focus(), 300);
}
function closeMissionForm() { modal.hidden = true; }

document.getElementById("mission-cancel").onclick = closeMissionForm;
document.getElementById("mission-form").onsubmit = e => {
  e.preventDefault();
  const title = missionText.value.trim();
  if (!title) { missionText.focus(); return; }
  if (editing >= 0) {
    missions[editing].title = title;            // 編集
  } else {
    missions.push({ title, done: false });      // 新しく登録
    justAdded = missions.length - 1;
  }
  closeMissionForm();
  drawMissions();
};
// 改行キーで登録できるようにする(Shift+改行は改行)
missionText.onkeydown = e => {
  if (e.key === "Enter" && !e.shiftKey && !e.isComposing) {
    e.preventDefault();
    document.getElementById("mission-form").requestSubmit();
  }
};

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

let mp = 100; // 自分のMP(回復で30使う。1ラウンドごとに10回復)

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
  // 回復ボタン:MPが足りないとき・HPが満タンのときは押せない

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
  mp = 100;
  // 選んだ人だけでパーティを組む(まこと → たけし → ひかる の順)
  order = MEMBERS.map((m, i) => i).filter(i => selectedPlayers.includes(MEMBERS[i].name));
  // 人数に合った背景(矢印の数がちがう)にする
  document.getElementById("turn-bg").src = `images/turn-bg-${order.length}.png`;
  document.getElementById("result-bg").src = `images/result-base-${order.length}.png`;
  attacks = 0;
  guards = 0;
  roundActions = [];
  step = 0;
  busy = false;
  document.getElementById("guard-dome").classList.remove("on");
  drawHP();
  drawAvatars();
  go("turn");
}

// ===== コマンド =====
// アタック:ゴーレムにダメージ
// ガード  :このラウンドのゴーレムの攻撃をふせぐ(ダメージ0)
// 回復    :MPを30使ってパーティのHPを25回復(実機では仲間とデバイスを重ねる)
// 全員がアタックを選んだラウンドは、最後に「みんなでアタック！」の合体攻撃
const MOTIONS = ["ななめ斬り！", "たて斬り！", "よこ斬り！"];
const HEAL_COST = 30;
const HEAL_AMOUNT = 25;
let guards = 0;          // このラウンドでガードした人数
let roundActions = [];   // このラウンドでみんなが選んだコマンド

// 台本の順番(タップするたびに1つずつ進む)
//   A:アタック！ B:ガード！ / A:もう一回！ B:俺もアタック！ /
//   A:一旦回復しよう！ B:俺はガードするよ / A:アタック！ B:アタック！(みんなでアタック！)
const SCRIPT = ["attack", "guard", "attack", "attack", "heal", "guard", "attack", "attack"];
let step = 0;

function nextAction() {
  const type = SCRIPT[step] || "attack";   // 台本が終わったあとはアタック
  step += 1;
  return type;
}

function act(type) {
  if (busy) return;
  // 回復できないとき(MPが足りない・HPが満タン)はアタックにする
  if (type === "heal" && (mp < HEAL_COST || partyHP >= 100)) type = "attack";
  busy = true;
    roundActions.push(type);

  const member = MEMBERS[order[0]];
  replay(document.querySelector(`#turn-avatars [data-member="${order[0]}"]`), "hit");

  if (type === "attack") {
    const dmg = 8 + Math.floor(Math.random() * 10);
    const motion = Math.floor(Math.random() * 3);
    hitGolem(dmg, [motion]);
    popDamage("turn", dmg, member.name + "のアタック！ " + MOTIONS[motion]);
    vibrate(120);
  }

  if (type === "guard") {
    guards += 1;
    document.getElementById("guard-dome").classList.add("on");
    popDamage("turn", "ガード！", member.name + "がみんなを守る", "guard");
    vibrate([40, 30, 40]);
  }

  if (type === "heal") {
    const h = Math.min(HEAL_AMOUNT, 100 - partyHP);
    mp -= HEAL_COST;
    partyHP += h;
    drawHP();
    vibrate([60, 40, 60]);
    popDamage("turn", "+" + h, member.name + "と重ねて回復！", "heal");
    sparkles();
  }

  if (bossHP <= 0) { win(); return; }
  nextTurn();
}

// ゴーレムにダメージを与える(motions の向きに白い線を出す)
function hitGolem(dmg, motions) {
  bossHP = Math.max(0, bossHP - dmg);
  drawHP();
  const golem = document.querySelector(".golem-wrap");
  replay(golem, "hit");
  setTimeout(() => golem.classList.remove("hit"), 500); // ゆらゆら(待機)の動きに戻す
  motions.forEach((m, i) => setTimeout(() => slashEffect(m), i * 90));
}

function sparkles() {
  for (let i = 0; i < 14; i++) {
    const sp = document.createElement("i");
    sp.className = "sparkle";
    sp.style.left = (20 + Math.random() * 60) + "%";
    sp.style.top = (70 + Math.random() * 14) + "%";
    sp.style.animationDelay = (Math.random() * .4) + "s";
    document.getElementById("turn").appendChild(sp);
    setTimeout(() => sp.remove(), 1500);
  }
}

function win() {
  setTimeout(() => {
    setMessage("WIN!!!", "win");
    queue = [() => { selectedPlayers = []; reward("list", true); }]; // 勝ったら選択をリセットしてEXPへ(背景はバトル画面)
    go("result");
    vibrate([80, 60, 80, 60, 250]);
    busy = false;
  }, 1000);
}

// 次の人へ(矢印の向きに入れ替え)。全員が行動し終わったら、合体攻撃 → ゴーレムの攻撃
function nextTurn() {
  setTimeout(() => {
    order.push(order.shift());
    drawAvatars();
    attacks += 1;
    if (attacks < order.length) {
      busy = false;
        return;
    }
    // 2人以上で、全員がアタックを選んでいたら「みんなでアタック！」
    if (order.length >= 2 && roundActions.every(a => a === "attack")) {
      setTimeout(() => {
        const c = document.createElement("p");
        c.className = "call";
        c.innerHTML = "みんなで<br>アタックしよう！";
        document.getElementById("turn").appendChild(c);
        setTimeout(() => c.remove(), 1300);
        setTimeout(comboAttack, 1300);
      }, 300);
    } else {
      setTimeout(golemAttack, 700);
    }
  }, 600);
}

function comboAttack() {
  const dmg = 18 + Math.floor(Math.random() * 9);
  hitGolem(dmg, [0, 1, 2]);
  const f = document.createElement("i");
  f.className = "combo-flash";
  document.getElementById("turn").appendChild(f);
  setTimeout(() => f.remove(), 700);
  popDamage("turn", dmg, "みんなでアタック！", "combo");
  vibrate([100, 50, 100, 50, 300]);
  if (bossHP <= 0) { win(); return; }
  setTimeout(golemAttack, 1300);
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
  mp = Math.min(100, mp + 10); // 1ラウンドごとにMPが少し回復
  const d = guards > 0 ? 0 : 14 + Math.floor(Math.random() * 9);   // だれかがガードしていたらダメージ0
  partyHP = Math.max(0, partyHP - d);
  drawHP();
  setMessage(guards > 0
    ? `クリスタルゴーレムの攻撃！<br>ガードでふせいだ！ダメージ 0`
    : `クリスタルゴーレムの攻撃！<br>パーティに ${d} のダメージ`);
  guards = 0;
  roundActions = [];
  document.getElementById("guard-dome").classList.remove("on");
  go("result");
  if (d > 0) {
    popDamage("result", d, null, "to-party");
    vibrate([200, 80, 200]);
    replay(document.getElementById("result"), "shake");
    replay(document.querySelector("#result .red-flash"), "on");
  } else {
    popDamage("result", "0", "ガード成功！", "guard");
    vibrate(60);
  }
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
let arrived = false;      // 目的地に着いてポイントGetした直後か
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
  if (walked >= totalLen) {             // 目的地に着いた → ポイントGet
    walking = false;
    arrived = true;
    vibrate(150);
    setTimeout(() => reward("map"), 500);
    return;
  }
  requestAnimationFrame(walkStep);
}

function startWalking() {
  if (arrived) { arrived = false; drawWalker(); return; }        // ポイントGetから戻ったときは、目的地で止まったまま
  if (walked >= totalLen) { walked = 0; secretFound = false; }   // 次に地図を開いたら最初から
  drawWalker();
  walking = true;
  lastTime = performance.now();
  requestAnimationFrame(walkStep);
}

// ===== 最初の画面 =====
drawHP();
drawAvatars();
go("mission");
