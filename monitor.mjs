import { chromium } from "playwright";
import fs from "node:fs/promises";
import crypto from "node:crypto";
import { collectLinkareer } from "./linkareer.mjs";
import { collectKdt70 } from "./work24-kdt.mjs";
import { collectInternSource, superUrl, ssgUrl } from "./intern-sources.mjs";
import { collectAict, aictUrl } from "./aict.mjs";
import { fetchPublicHtml } from "./public-html.mjs";
const STATE_PATH = new URL("./state.json", import.meta.url);
const ALERT_PATH = new URL("./alert.md", import.meta.url);

const sites = [
  {
    id: "kanc_education",
    name: "한국나노기술원 교육 공지사항",
    url: "https://css.kanc.re.kr/cgnb02/snb05.do?page=1&hcid=1995",
    selectors: ['tbody a[href*="snb05.do?mode=view"][href*="&cid="][href*="&hcid=1995"]'],
    accept: /./,
    reject: /^$/,
    newOnly: true
  },
  { id: "aict_gspec", name: "차세대융합기술연구원 G-SPEC 공지", url: aictUrl, newOnly: true },
  { id: "superookie_intern", name: "슈퍼루키 국내 단기 인턴 (선택 직무·재학생)", url: superUrl.href, newOnly: true },
  { id: "ssgsag_intern", name: "슥삭 체험형 인턴 (개발·엔지니어링·제조/생산·재학생)", url: ssgUrl, newOnly: true },
  {
    id: "work24_kdt70",
    name: "고용24 반도체 KDT (달력 70일 이하)",
    url: "https://m.work24.go.kr/hr/a/a/1100/trnnCrsInf2.do?keyword=%EB%B0%98%EB%8F%84%EC%B2%B4",
    newOnly: true
  },
  {
    id: "linkareer_intern",
    name: "링커리어 국내 단기 인턴 (재학생 지원 가능)",
    url: "https://linkareer.com/list/intern?orderBy_direction=DESC&orderBy_field=RECENT&page=1",
    newOnly: true
  },
  {
    id: "semi",
    name: "SEMI Korea 교육 프로그램",
    url: "https://semikrprogram.com/",
    selectors: [".pr_big_title"],
    accept: /./,
    reject: /^$/,
    newOnly: true
  },
  {
    id: "work24_winter",
    enabled: false,
    disabledReason: "GitHub 서버에서 지속적인 연결 시간 초과. 사용자 동의로 감시 제외.",
    name: "고용24 청년 일경험 (참여 시작 2026-12-01~2027-02-28)",
    url: "https://yw.work24.go.kr/d/a/selectWkexPrgmList.do?operBe=1&operBgde=2026-12-01&operEnde=2027-02-28&recordCountPerPage=48&listCnt=48&currentPageNo=1",
    newOnly: true
  },
  {
    id: "boottent",
    name: "부트텐트 반도체·디스플레이",
    url: "https://boottent.com/camps?industries=003&tagCodes=300",
    selectors: ["#default-bootcamp-list tr:has(> th a[href*='/camps/'])"],
    accept: /./,
    reject: /부트캠프 리스트|추천|비교정리/
  },
  {
    id: "ksia",
    name: "KSIA 예비취업자 교육",
    url: "https://infra.ksia.or.kr/user/Wo/WoUser0101.do?SCH_PRM_GB=002&CURRENT_MENU_CODE=MENU0046&TOP_MENU_CODE=MENU0040",
    selectors: ["a"],
    accept: /모집기간|교육기간|반도체|소자|공정|패키징|실습|부트캠프/,
    reject: /개인정보|이메일무단|전체보기|관심목록|사업 소개|커뮤니티/
  },
  {
    id: "snu_isrc",
    name: "서울대 ISRC 교육",
    url: "https://isrc.snu.ac.kr/edu/school/event/list?",
    selectors: ["#event_list_rg > ul.event-list > li.name p"],
    accept: /접수기간|모집안내|교육기간|인턴십/,
    reject: /개인정보|로그인|회원가입/
  },
  {
    id: "hace",
    name: "H-ACE 교육",
    url: "https://stormy-swoop-e2e.notion.site/2026-H-ACE-318e4f105f3580329e9eecd2a1237486",
    selectors: ["a"],
    accept: /접수중|예정|모집|교육|과정|이벤트/,
    reject: /종료|마감 과정|찾아오시는 길|FAQ|자주 묻는 질문/
  },
  {
    id: "suwon",
    name: "수원시 직업교육훈련",
    url: "https://www.suwon.go.kr:22871/M000149/S001/fw/bbs/board/00007/list.do",
    selectors: ["a[href*='view.do']"],
    accept: /./,
    reject: /개인정보|이용약관/
  },
  {
    id: "ekcdi",
    name: "한국커리어개발원 온라인 과정",
    url: "https://www.ekcdi.co.kr/html/trainning/trainning_online.php",
    selectors: ["a"],
    accept: /과정|교육|강의|실습/,
    reject: /공지사항|수강안내|대학\/기업교육|교육신청|취업준비전략/
  },
  {
    id: "postech",
    name: "POSTECH 환동해 글로컬 연합 아카데미",
    url: "https://popens.postech.ac.kr/contents/03_apply/sub01.html",
    selectors: ["h2", "a"],
    accept: /20\d{2}년.*(교육|과정)|취업준비형|반도체|이차전지|바이오제약/,
    acceptTitle: /^20\d{2}년.*(교육|과정)/,
    reject: /교육신청$|교육과정$/
  },
  {
    id: "ust",
    name: "UST 연구인턴십",
    url: "https://intern.ust.ac.kr/home",
    selectors: ["a", "h2"],
    accept: /인턴십|인턴 모집/,
    reject: /연구인턴십$/
  },
  {
    id: "skku_eee_notice",
    group: "school",
    name: "성균관대 전자전기공학부 학부공지",
    url: "https://eee.skku.edu/eee/notice.do",
    selectors: ["a[href*='mode=view']"],
    accept: /./,
    reject: /개인정보|이메일무단|네티즌윤리/
  },
  {
    id: "skku_eee_total",
    group: "school",
    name: "성균관대 전자전기공학부 통합공지",
    url: "https://eee.skku.edu/eee/notice_total.do",
    selectors: ["a[href*='mode=view']"],
    accept: /./,
    reject: /개인정보|이메일무단|네티즌윤리/
  },
  {
    id: "skku_ice_notice",
    group: "school",
    name: "성균관대 정보통신대학 학부공지",
    url: "https://ice.skku.edu/ice/notice.do",
    selectors: ["a[href*='mode=view']"],
    accept: /./,
    reject: /개인정보|이메일무단|네티즌윤리/
  },
  {
    id: "skku_ase_notice",
    group: "school",
    name: "성균관대 차세대반도체공학연계전공 공지",
    url: "https://ase.skku.edu/ase/notice.do",
    selectors: ["a[href*='mode=view']"],
    accept: /./,
    reject: /개인정보|이메일무단|네티즌윤리/
  }
];

const siteGroup = process.env.SITE_GROUP || "training";
const activeSites = sites.filter(site => site.enabled !== false && (siteGroup === "all" || (site.group || "training") === siteGroup));

const clean = value => String(value ?? "")
  .replace(/\s+/g, " ")
  .replace(/[|•]+/g, " ")
  .trim();

const digest = value => crypto.createHash("sha256").update(value).digest("hex").slice(0, 20);

function itemKey(site, item) {
  const title = clean(item.title).slice(0, 180);
  let source = clean(item.url);

  // The integrated notice board generates a new, random itemId on every
  // request.  It is not an article identifier, so using the full URL makes
  // every existing post look new on every run.  viewBoardId + title is stable.
  if (site.id === "skku_eee_total") {
    try {
      const url = new URL(source);
      source = `${url.searchParams.get("viewBoardId") || ""}|${title}`;
    } catch {
      source = title;
    }
  } else if (!source || source === site.url || source.startsWith("javascript:") || source.endsWith("#")) {
    // A heading without a detail link is saved with the site's landing URL.
    // Both the collected heading and its saved version must use its title.
    source = title;
  }

  return digest(`${site.id}|${source}`);
}

function statusOf(text) {
  const match = text.match(/접수\s?가능|접수\s?중|모집\s?중|모집\s?전|접수\s?대기|모집\s?마감|마감|종료|Closed/i);
  return match ? clean(match[0]).toLowerCase() : "";
}

function periodOf(text) {
  const matches = text.match(/20\d{2}[.\-/년]\s?\d{1,2}[.\-/월]\s?\d{1,2}(?:일)?(?:\s+\d{1,2}:\d{2}(?::\d{2})?)?/g);
  return matches ? matches.slice(0, 4).map(clean).join(" ~ ") : "";
}

function isOpen(status) {
  return /접수가능|접수중|모집중/.test(status.replace(/\s/g, ""));
}

function isWaiting(status) {
  return /모집전|접수대기/.test(status.replace(/\s/g, ""));
}

async function collect(page, site, oldSite) {
  if (site.id === "aict_gspec") return collectAict(page, site);
  if (site.id === "work24_kdt70") return collectKdt70(page, site);
  if (site.id === "linkareer_intern") return collectLinkareer(page, site, oldSite);
  if (["superookie_intern", "ssgsag_intern"].includes(site.id)) return collectInternSource(page, site, oldSite);
  if (site.id === "work24_winter") return collectWork24(page, site);
  if (site.group === "school" || ["kanc_education", "ksia", "semi", "suwon", "ekcdi", "postech"].includes(site.id)) {
    let html;
    if (site.group === "school" || ["ksia", "kanc_education"].includes(site.id)) {
      html = await fetchPublicHtml(page, site.url);
    } else {
      const response = await page.request.get(site.url, { timeout: 45000 });
      if (!response.ok()) throw new Error(`HTTP ${response.status()}`);
      html = await response.text();
    }
    await page.route("**/*", route => route.abort());
    await page.setContent(`<base href="${site.url}">` + html.replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, ""), { waitUntil: "domcontentloaded" });
  } else {
    const response = await page.goto(site.url, { waitUntil: "domcontentloaded", timeout: 60000 });
    if (response && !response.ok()) throw new Error(`HTTP ${response.status()}`);
  }
  if (site.id === "boottent") {
    await page.locator(site.selectors[0]).first().waitFor({ state: "attached", timeout: 30000 });
  }
  if (site.id === "snu_isrc") {
    await page.locator(site.selectors[0]).first().waitFor({ state: "attached", timeout: 30000 });
  }
  await page.waitForTimeout(site.id === "hace" ? 7000 : 2500);

  const raw = await page.evaluate(({ selectors }) => {
    const nodes = [...new Set(selectors.flatMap(selector => [...document.querySelectorAll(selector)]))];
    const normalize = value => String(value ?? "").replace(/\s+/g, " ").trim();
    const nearestUsefulText = element => {
      const eventCard = element.closest("#event_list_rg > ul.event-list");
      if (eventCard) return normalize(eventCard.innerText || eventCard.textContent);
      let current = element;
      let best = normalize(element.innerText || element.textContent);
      for (let i = 0; i < 5 && current?.parentElement; i += 1) {
        current = current.parentElement;
        const text = normalize(current.innerText || current.textContent);
        if (text.length >= best.length && text.length <= 900) best = text;
        if (/모집기간|접수기간|교육기간|모집중|접수중|모집전|접수 대기/.test(text) && text.length <= 900) return text;
      }
      return best;
    };
    return nodes.map(element => {
      const imageAlt = [...element.querySelectorAll?.("img[alt]") ?? []].map(img => img.alt).join(" ");
      const ownAlt = element instanceof HTMLImageElement ? element.alt : "";
      const nestedHeading = element.querySelector?.("h2")?.innerText || "";
      const title = normalize(nestedHeading || element.innerText || element.getAttribute?.("aria-label") || element.getAttribute?.("title") || ownAlt || imageAlt);
      const href = element.href || element.closest?.("a")?.href || element.querySelector?.("a[href*='/camps/']")?.href || "";
      return { title, href, context: nearestUsefulText(element) };
    });
  }, { selectors: site.selectors });

  const items = new Map();
  for (const candidate of raw) {
    const title = clean(candidate.title);
    if (site.id === "snu_isrc" && /^(?:접수|교육)\s*완료$/.test(title)) continue;
    const context = clean(candidate.context);
    const searchable = `${title} ${context}`;
    if (title.length < 5 || !site.accept.test(searchable) || site.reject.test(searchable)) continue;
    if (site.acceptTitle && !site.acceptTitle.test(title)) continue;
    let href = clean(candidate.href);
    try {
      const parsed = new URL(href);
      for (const key of [...parsed.searchParams.keys()]) {
        if (["card", "pvs", "article.offset", "articleLimit"].includes(key) || key.startsWith("utm_")) parsed.searchParams.delete(key);
      }
      href = parsed.toString();
    } catch {
      // Relative and javascript links are handled by the fallback title key below.
    }
    const canonicalTitle = title.length > 180 ? title.slice(0, 180) : title;
    const key = itemKey(site, { title: canonicalTitle, url: href });
    const existing = items.get(key);
    const item = {
      key,
      title: canonicalTitle,
      url: href || site.url,
      status: statusOf(searchable),
      period: site.group === "school" ? "" : periodOf(searchable),
      context: context.slice(0, 500)
    };
    if (!existing || item.context.length > existing.context.length) items.set(key, item);
  }

  if (!items.size) throw new Error("감시할 모집·교육 항목을 찾지 못했습니다.");
  return [...items.values()].slice(0, 100);
}

async function collectWork24(page, site) {
  const items = new Map();
  let pages = 1;
  for (let pageNo = 1; pageNo <= pages; pageNo += 1) {
    const url = new URL(site.url);
    url.searchParams.set("currentPageNo", String(pageNo));
    let html;
    for (let attempt = 1; attempt <= 3; attempt += 1) {
      try {
        const response = await page.request.get(url.href, { timeout: 45000 });
        if (!response.ok()) throw new Error(`고용24 HTTP ${response.status()}`);
        html = await response.text();
        if (!/totalRecordCount/.test(html)) throw new Error("고용24 검색 결과가 아닌 응답을 받았습니다.");
        break;
      } catch (error) {
        if (attempt === 3) throw error;
      }
    }
    // Parse server-rendered results without loading slow third-party scripts.
    await page.route("**/*", route => route.abort());
    await page.setContent(html.replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, ""), { waitUntil: "domcontentloaded" });
    const total = html.match(/totalRecordCount\s*:\s*"(\d+)"/);
    const pageCount = html.match(/totalPageCount\s*:\s*"(\d+)"/);
    if (!total || !pageCount || await page.locator("#operBgde").inputValue() !== "2026-12-01" || await page.locator("#operEnde").inputValue() !== "2027-02-28") {
      throw new Error("고용24 검색 결과 또는 참여기간 조건을 확인하지 못했습니다.");
    }
    pages = Number(pageCount[1]);
    if (pages > 100) throw new Error("고용24 검색 결과가 예상 범위를 초과했습니다.");
    const rows = await page.locator(".card:has(a[href*='fn_searchDetail'])").evaluateAll(cards => cards.map(card => {
      const link = card.querySelector("a[href*='fn_searchDetail']");
      const field = label => [...card.querySelectorAll("li")].find(li => li.querySelector("strong")?.textContent.trim() === label)?.querySelector("span")?.textContent.replace(/[\s\u200b]+/g, " ").trim() || "";
      return { title: link.textContent.trim(), href: link.getAttribute("href"), participation: field("일경험기간"), recruitment: field("모집기간"), context: card.textContent.replace(/[\s\u200b]+/g, " ").trim() };
    }));
    if (Number(total[1]) > 0 && !rows.length) throw new Error("고용24 공고 목록 구조를 확인하지 못했습니다.");
    for (const row of rows) {
      const id = row.href.match(/fn_searchDetail\('([^']+)','([^']+)'\)/);
      const date = row.participation.match(/^(\d{2})-(\d{2})-(\d{2})/);
      if (!id || !date) throw new Error("고용24 공고 식별자 또는 참여 시작일을 읽지 못했습니다.");
      const start = `20${date[1]}-${date[2]}-${date[3]}`;
      if (start < "2026-12-01" || start > "2027-02-28") throw new Error("고용24 참여 시작일 필터가 적용되지 않았습니다.");
      const detail = new URL(id[1] === "C" ? "/d/a/selectEntrTrvlPrgmDtal.do" : "/d/a/selectItrnPrjtEsgPrgmDtal.do", site.url);
      detail.searchParams.set("untyPrgmCtn", id[2]);
      const item = { title: clean(row.title), url: detail.href, status: "", period: `모집 ${row.recruitment} / 참여 ${row.participation}`, context: clean(row.context).slice(0, 500) };
      item.key = itemKey(site, item);
      items.set(item.key, item);
    }
  }
  return [...items.values()];
}

async function main() {
  const previous = JSON.parse(await fs.readFile(STATE_PATH, "utf8"));
  const next = { version: 1, initialized: true, checkedAt: new Date().toISOString(), sites: { ...(previous.sites ?? {}) } };
  for (const site of sites.filter(site => site.enabled === false && (site.group || "training") === siteGroup)) {
    next.sites[site.id] = { ...previous.sites?.[site.id], disabled: true, disabledReason: site.disabledReason };
  }
  const alerts = [];
  const browser = await chromium.launch({ headless: true });
  const context = await browser.newContext({
    locale: "ko-KR",
    timezoneId: "Asia/Seoul",
    ignoreHTTPSErrors: true,
    userAgent: "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/130 Safari/537.36"
  });

  try {
    for (const site of activeSites) {
      const oldSite = previous.sites?.[site.id] ?? { items: [], failures: 0 };
      const siteInitialized = Array.isArray(previous.sites?.[site.id]?.items);
      const page = await context.newPage();
      try {
        let items;
        try {
          items = await collect(page, site, oldSite);
        } catch (error) {
          console.warn(`${site.id}: 첫 조회 실패, 5초 후 전체 조회 재시도`);
          await page.waitForTimeout(5000);
          items = await collect(page, site, oldSite);
        }
        // Recompute keys from saved data so this also migrates old state that
        // contains the volatile integrated-board itemId values.
        const oldItems = new Map((oldSite.items ?? []).map(item => [itemKey(site, item), item]));
        const changes = [];
        const seenKeys = new Set(oldSite.seenKeys ?? oldItems.keys());
        const recoveringWithoutBaseline = !site.newOnly && (oldSite.failures ?? 0) > 0 && (oldSite.items?.length ?? 0) === 0;
        if (siteInitialized && !recoveringWithoutBaseline) {
          for (const item of items) {
            const old = oldItems.get(item.key);
            if (!old && (!site.newOnly || !seenKeys.has(item.key))) {
              changes.push({ type: "새 항목", item });
            } else if (!site.newOnly && site.group !== "school" && isWaiting(old.status) && isOpen(item.status)) {
              changes.push({ type: `${old.status || "대기"} → ${item.status}`, item });
            } else if (!site.newOnly && site.group !== "school" && old.period && item.period && old.period !== item.period) {
              changes.push({ type: "접수·교육 일정 변경", item });
            }
          }
        }
        if (changes.length) alerts.push({ site, changes });
        next.sites[site.id] = { name: site.name, url: site.url, failures: 0, checkedAt: new Date().toISOString(), lastAttemptAt: new Date().toISOString(), items };
        if (items.metadata) Object.assign(next.sites[site.id], items.metadata);
        console.log(`${site.id}: OK (${items.length}개)`);
        if (site.newOnly) next.sites[site.id].seenKeys = [...new Set([...seenKeys, ...items.map(item => item.key)])];
      } catch (error) {
        const failures = (oldSite.failures ?? 0) + 1;
        console.error(`${site.id}: ERROR ${String(error.message ?? error)}`);
        next.sites[site.id] = { ...oldSite, name: site.name, url: site.url, failures, lastAttemptAt: new Date().toISOString(), lastError: String(error.message ?? error) };
        if (failures >= 5 && !oldSite.failureAlerted) {
          next.sites[site.id].failureAlerted = true;
          alerts.push({ site, changes: [{ type: `연속 ${failures}회 확인 실패`, item: { title: String(error.message ?? error), url: site.url, status: "점검 필요", period: "" } }] });
        }
      } finally {
        await page.close();
      }
    }
  } finally {
    await browser.close();
  }

  if (process.env.DRY_RUN !== "true") await fs.writeFile(STATE_PATH, `${JSON.stringify(next, null, 2)}\n`, "utf8");
  const headings = { all: "# 교육·인턴 모집 및 성균관대 공지 알림", school: "# 학교 공지사항 새 글 알림" };
  const lines = [headings[siteGroup] || "# 교육·인턴 모집 변경 알림", ""];
  for (const alert of alerts) {
    lines.push(`## ${alert.site.name}`, "");
    for (const { type, item } of alert.changes) {
      lines.push(`- **${type}**: [${item.title}](${item.url || alert.site.url})`);
      if (item.status) lines.push(`  - 상태: ${item.status}`);
      if (item.period) lines.push(`  - 확인된 일정: ${item.period}`);
      for (const reason of item.matchReasons || []) lines.push(`  - ${reason}`);
    }
    lines.push("");
  }
  if (process.env.DRY_RUN !== "true") await fs.writeFile(ALERT_PATH, alerts.length ? `${lines.join("\n")}\n` : "", "utf8");

  const output = process.env.GITHUB_OUTPUT;
  if (output) {
    await fs.appendFile(output, `alert=${alerts.length ? "true" : "false"}\n`, "utf8");
    await fs.appendFile(output, `alert_count=${alerts.reduce((sum, entry) => sum + entry.changes.length, 0)}\n`, "utf8");
  }
  console.log(previous.initialized ? `확인 완료: ${alerts.length}개 사이트에서 변경 감지` : "첫 실행 기준선 저장 완료");
  const failed = activeSites.filter(site => next.sites[site.id].failures > 0);
  if (failed.length === activeSites.length || (process.env.DRY_RUN === "true" && failed.length)) {
    process.exitCode = 1;
  }
}

await main();
