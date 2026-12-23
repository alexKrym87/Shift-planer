
const $ = (id) => document.getElementById(id);
const STORAGE_KEY = "shiftPlannerData_v1";
const MONTHS = ["Январь","Февраль","Март","Апрель","Май","Июнь","Июль","Август","Сентябрь","Октябрь","Ноябрь","Декабрь"];

const today = new Date();
let current = new Date(today.getFullYear(), today.getMonth(), 1);
let selectedDay = null;
let store = loadStore();

function loadStore() {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY)) || {};
    return {
      settings: {
        hours: saved.settings?.hours ?? 12,
        rate: saved.settings?.rate ?? 300,
        bonusPercent: saved.settings?.bonusPercent ?? 100
      },
      months: saved.months || {}
    };
  } catch {
    return {
      settings: {hours:12,rate:300,bonusPercent:100},
      months: {}
    };
  }
}

function persist() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(store));
}

function keyFor(date=current) {
  return `${date.getFullYear()}-${String(date.getMonth()+1).padStart(2,"0")}`;
}

function monthData(key=keyFor()) {
  return store.months[key] || {};
}

function money(value) {
  return `${Math.round(value).toLocaleString("ru-RU")} ₽`;
}

function monthTitle(date=current) {
  return `${MONTHS[date.getMonth()]} ${date.getFullYear()}`;
}

function basePay(r) {
  return r.hours*r.rate + r.overtime*r.rate*2;
}

function bonusRate(r) {
  return r.bonusPercent ?? store.settings.bonusPercent ?? 100;
}

function bonusPay(r) {
  return basePay(r)*bonusRate(r)/100;
}

function dayPay(r) {
  return basePay(r)+bonusPay(r);
}

function setMonthRecord(day, record) {
  const key = keyFor();
  store.months[key] ||= {};

  if (record) store.months[key][day] = record;
  else delete store.months[key][day];

  persist();
}

function render() {
  $("month-label").textContent = monthTitle();
  $("month-status").textContent =
    keyFor() === keyFor(today) ? "Текущий месяц" : "Архив / план";

  const data = monthData();
  const days = Object.values(data);

  const base = days.reduce((sum,r)=>sum+basePay(r),0);
  const bonus = days.reduce((sum,r)=>sum+bonusPay(r),0);
  const total = base+bonus;

  const regularHours = days.reduce((sum,r)=>sum+r.hours,0);
  const overtimeHours = days.reduce((sum,r)=>sum+r.overtime,0);

  $("month-total").textContent = money(total);
  $("work-days").textContent = days.length;
  $("regular-hours").textContent = `${regularHours} ч`;
  $("overtime-hours").textContent = `${overtimeHours} ч`;
  $("overtime-pay").textContent = money(
    days.reduce((sum,r)=>sum+r.overtime*r.rate*2,0)
  );

  if ($("bonus-total")) {
    $("bonus-total").textContent = money(bonus);
  }

  if ($("base-total")) {
    $("base-total").textContent = money(base);
  }

  renderCalendar();
  renderHistory();
}

function renderCalendar() {
  const year=current.getFullYear();
  const month=current.getMonth();
  const firstDay=(new Date(year,month,1).getDay()+6)%7;
  const count=new Date(year,month+1,0).getDate();
  const data=monthData();
  const calendar=$("calendar");

  calendar.innerHTML="";

  for(let i=0;i<firstDay;i++) {
    calendar.append(document.createElement("div"));
  }

  for(let day=1;day<=count;day++) {
    const record=data[day];
    const button=document.createElement("button");

    button.type="button";
    button.className="day";

    if(record) button.classList.add(record.type);
    if(record?.overtime>0) button.classList.add("has-overtime");

    if(
      year===today.getFullYear() &&
      month===today.getMonth() &&
      day===today.getDate()
    ) {
      button.classList.add("today");
    }

    const number=document.createElement("span");
    number.className="number";
    number.textContent=day;

    const tag=document.createElement("span");
    tag.className="tag";

    tag.textContent=record
      ? `${record.type==="first"?"1-я":"2-я"}${record.overtime>0?" · +ч":""}`
      : "Выходной";

    button.append(number,tag);
    button.addEventListener("click",()=>openEditor(day));
    calendar.append(button);
  }
}

function renderHistory() {
  const list=$("history-list");
  list.innerHTML="";

  const keys=Object.keys(store.months).sort().reverse();

  if(!keys.length) {
    const empty=document.createElement("p");
    empty.className="muted";
    empty.textContent="История появится после добавления первой смены.";
    list.append(empty);
    return;
  }

  keys.forEach(key=>{
    const records=Object.values(store.months[key]);
    const total=records.reduce((s,r)=>s+dayPay(r),0);
    const [y,m]=key.split("-").map(Number);

    const row=document.createElement("div");
    row.className="history-row";

    const left=document.createElement("button");
    left.innerHTML=`${MONTHS[m-1]} ${y}<small>${records.length} смен · ${records.reduce((s,r)=>s+r.hours+r.overtime,0)} ч</small>`;

    left.addEventListener("click",()=>{
      current=new Date(y,m-1,1);
      render();
    });

    const right=document.createElement("strong");
    right.textContent=money(total);

    row.append(left,right);
    list.append(row);
  });
}

function openEditor(day) {
  selectedDay=day;

  const record=monthData()[day];

  $("dialog-date").textContent=
    `${day} ${MONTHS[current.getMonth()]} ${current.getFullYear()}`;

  $("shift-type").value=record?.type||"first";
  $("shift-hours").value=record?.hours??store.settings.hours;
  $("shift-rate").value=record?.rate??store.settings.rate;
  $("shift-overtime").value=record?.overtime??0;

  if ($("shift-bonus")) {
    $("shift-bonus").value=
      record?.bonusPercent??store.settings.bonusPercent;
  }

  updatePreview();
  $("shift-dialog").showModal();
}

function updatePreview() {
  const hours=Math.max(0,Number($("shift-hours").value)||0);
  const rate=Math.max(0,Number($("shift-rate").value)||0);
  const overtime=Math.max(0,Number($("shift-overtime").value)||0);

  const bonusPercent=$("shift-bonus")
    ? Math.max(0,Number($("shift-bonus").value)||0)
    : store.settings.bonusPercent;

  const regular=hours*rate;
  const overtimePay=overtime*rate*2;
  const base=regular+overtimePay;
  const bonus=base*bonusPercent/100;
  const total=base+bonus;

  $("regular-preview").textContent=money(regular);
  $("overtime-preview").textContent=money(overtimePay);
  $("day-preview").textContent=money(total);

  if ($("bonus-preview")) {
    $("bonus-preview").textContent=money(bonus);
  }
}

["shift-hours","shift-rate","shift-overtime","shift-bonus"]
  .forEach(id=>{
    if ($(id)) {
      $(id).addEventListener("input",updatePreview);
    }
  });

$("shift-form").addEventListener("submit",event=>{
  event.preventDefault();

  const hours=Number($("shift-hours").value);
  const rate=Number($("shift-rate").value);
  const overtime=Number($("shift-overtime").value);

  const bonusPercent=$("shift-bonus")
    ? Number($("shift-bonus").value)
    : store.settings.bonusPercent;

  if(
    !Number.isFinite(hours)||hours<=0||hours>24||
    !Number.isFinite(rate)||rate<0||
    !Number.isFinite(overtime)||overtime<0||overtime>24||
    !Number.isFinite(bonusPercent)||bonusPercent<0||bonusPercent>500
  ) {
    alert("Проверьте часы, тариф и премию. Премия должна быть от 0 до 500%.");
    return;
  }

  setMonthRecord(selectedDay,{
    type:$("shift-type").value,
    hours,
    rate,
    overtime,
    bonusPercent
  });

  $("shift-dialog").close();
  render();
});

$("delete-shift").addEventListener("click",()=>{
  setMonthRecord(selectedDay,null);
  $("shift-dialog").close();
  render();
});

$("close-dialog").addEventListener("click",()=>$("shift-dialog").close());

$("prev-month").addEventListener("click",()=>{
  current=new Date(current.getFullYear(),current.getMonth()-1,1);
  render();
});

$("next-month").addEventListener("click",()=>{
  current=new Date(current.getFullYear(),current.getMonth()+1,1);
  render();
});

$("settings-toggle").addEventListener("click",()=>{
  $("settings-panel").classList.toggle("hidden");
});

$("default-hours").value=store.settings.hours;
$("default-rate").value=store.settings.rate;

if ($("default-bonus")) {
  $("default-bonus").value=store.settings.bonusPercent;
}

$("save-settings").addEventListener("click",()=>{
  const hours=Number($("default-hours").value);
  const rate=Number($("default-rate").value);

  const bonusPercent=$("default-bonus")
    ? Number($("default-bonus").value)
    : store.settings.bonusPercent;

  if(
    !Number.isFinite(hours)||hours<=0||hours>24||
    !Number.isFinite(rate)||rate<0||
    !Number.isFinite(bonusPercent)||bonusPercent<0||bonusPercent>500
  ) {
    alert("Введите корректные значения. Премия — от 0 до 500%.");
    return;
  }

  store.settings={hours,rate,bonusPercent};
  persist();

  alert("Настройки сохранены.");
  render();
});

$("export-csv").addEventListener("click",()=>{
  const rows=[[
    "Месяц","Дата","Тип смены","Обычные часы",
    "Сверхурочные часы","Тариф","Обычная оплата",
    "Оплата сверхурочных","Начисления до премии",
    "Премия %","Сумма премии","Итого"
  ]];

  Object.entries(store.months)
    .sort(([a],[b])=>a.localeCompare(b))
    .forEach(([key,records])=>{
      Object.entries(records)
        .sort(([a],[b])=>Number(a)-Number(b))
        .forEach(([day,r])=>{
          rows.push([
            key,
            `${key}-${String(day).padStart(2,"0")}`,
            r.type==="first"?"Первая":"Вторая",
            r.hours,
            r.overtime,
            r.rate,
            r.hours*r.rate,
            r.overtime*r.rate*2,
            basePay(r),
            bonusRate(r),
            bonusPay(r),
            dayPay(r)
          ]);
        });
    });

  const csv="\uFEFF"+rows.map(row=>
    row.map(value=>`"${String(value).replaceAll('"','""')}"`).join(";")
  ).join("\r\n");

  const blob=new Blob([csv],{type:"text/csv;charset=utf-8"});
  const url=URL.createObjectURL(blob);
  const a=document.createElement("a");

  a.href=url;
  a.download="shift-planner-report.csv";
  a.click();

  URL.revokeObjectURL(url);
});

if("serviceWorker" in navigator) {
  window.addEventListener("load",()=>{
    navigator.serviceWorker.register("./sw.js").catch(()=>{});
  });
}

render();
