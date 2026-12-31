// Generates the Learning Leagues guide page (dist/leagues/index.html)
// with a horizontal Clash-of-Clans-inspired metallic track and interactive slider.
import { mkdir, writeFile } from 'node:fs/promises'
import { join, resolve } from 'node:path'
import { escapeHtml, ICONS } from '../ui/html.mjs'
import { renderStaticPage } from '../ui/page-shell.mjs'

export const LEAGUES_I18N = {
  it: {
    pageTitle: 'Poliglotta · Leghe di apprendimento',
    crumb: 'Leghe',
    h1: 'Leghe di apprendimento',
    lead: 'Ogni lezione e verifica superata con almeno il 95% ti fa salire tra 5 leghe e 25 gradi complessivi.',
    sliderLabel: 'Esplora la progressione',
    ptsUnit: 'pt',
    yourRank: 'Il tuo livello locale',
    metals: ['Bronzo', 'Argento', 'Oro', 'Platino', 'Smeraldo'],
    scoringTitle: 'Come si guadagnano i punti',
    sc1: '+1 pt per ogni lezione completata (≥ 95%)',
    sc2: '+5 pt per ogni verifica di capitolo superata (≥ 95%)',
    sc3: '+10 pt per ogni esame finale superato (≥ 95%)',
    sc4: '+1 grado ogni 25 pt accumulati (fino a Platino 5)',
    crownsTitle: 'Scudini e corone per lingua',
    crownsBody: 'Ogni lingua che studi ha il proprio scudino bandiera. Più livelli QCER completi (da A1 a C2), più il bordo e la corona evolvono da Rame fino a Platino.',
    btnLeaderboard: 'Classifiche',
    btnStudy: 'Inizia a studiare',
  },
  en: {
    pageTitle: 'Poliglotta · Learning leagues',
    crumb: 'Leagues',
    h1: 'Learning leagues',
    lead: 'Every lesson and test passed at 95% or higher advances you across 5 leagues and 25 total grades.',
    sliderLabel: 'Explore progression',
    ptsUnit: 'pts',
    yourRank: 'Your local rank',
    metals: ['Bronze', 'Silver', 'Gold', 'Platinum', 'Emerald'],
    scoringTitle: 'How points are earned',
    sc1: '+1 pt per completed lesson (≥ 95%)',
    sc2: '+5 pts per passed chapter test (≥ 95%)',
    sc3: '+10 pts per passed final exam (≥ 95%)',
    sc4: '+1 grade every 25 pts earned (up to Platinum 5)',
    crownsTitle: 'Language shields & crowns',
    crownsBody: 'Each language you study displays its own flag shield. As you complete CEFR levels (A1 to C2), its border and crown evolve from Copper to Platinum.',
    btnLeaderboard: 'Leaderboards',
    btnStudy: 'Start studying',
  },
  de: {
    pageTitle: 'Poliglotta · Lernligen',
    crumb: 'Ligen',
    h1: 'Lernligen',
    lead: 'Jede Lektion und jeder Test mit mindestens 95 % bringt dich durch 5 Ligen und 25 Stufen.',
    sliderLabel: 'Fortschritt erkunden',
    ptsUnit: 'Pkt',
    yourRank: 'Dein lokaler Rang',
    metals: ['Bronze', 'Silber', 'Gold', 'Platin', 'Smaragd'],
    scoringTitle: 'So erhältst du Punkte',
    sc1: '+1 Pkt pro abgeschlossener Lektion (≥ 95 %)',
    sc2: '+5 Pkt pro bestandenem Kapiteltest (≥ 95 %)',
    sc3: '+10 Pkt pro bestandener Abschlussprüfung (≥ 95 %)',
    sc4: '+1 Stufe alle 25 Pkt (bis Platin 5)',
    crownsTitle: 'Sprachschilde & Kronen',
    crownsBody: 'Jede gelernte Sprache hat ihr eigenes Flaggenschild. Mit abgeschlossenen Stufen (A1–C2) steigt es von Kupfer bis Platin.',
    btnLeaderboard: 'Ranglisten',
    btnStudy: 'Jetzt lernen',
  },
  es: {
    pageTitle: 'Poliglotta · Ligas de aprendizaje',
    crumb: 'Ligas',
    h1: 'Ligas de aprendizaje',
    lead: 'Cada lección y prueba superada con al menos 95 % te hace avanzar por 5 ligas y 25 grados.',
    sliderLabel: 'Explorar progresión',
    ptsUnit: 'pts',
    yourRank: 'Tu rango local',
    metals: ['Bronce', 'Plata', 'Oro', 'Platino', 'Esmeralda'],
    scoringTitle: 'Cómo se ganan puntos',
    sc1: '+1 pt por lección completada (≥ 95 %)',
    sc2: '+5 pts por prueba de capítulo superada (≥ 95 %)',
    sc3: '+10 pts por examen final superado (≥ 95 %)',
    sc4: '+1 grado cada 25 pts (hasta Platino 5)',
    crownsTitle: 'Escudos y coronas por idioma',
    crownsBody: 'Cada idioma que estudias muestra su propio escudo. Al completar niveles MCER (A1–C2), evoluciona de Cobre a Platino.',
    btnLeaderboard: 'Clasificaciones',
    btnStudy: 'Empezar a estudiar',
  },
  fr: {
    pageTitle: 'Poliglotta · Ligues d’apprentissage',
    crumb: 'Ligues',
    h1: 'Ligues d’apprentissage',
    lead: 'Chaque leçon et test réussi à 95 % minimum vous fait progresser à travers 5 ligues et 25 paliers.',
    sliderLabel: 'Explorer la progression',
    ptsUnit: 'pts',
    yourRank: 'Votre rang local',
    metals: ['Bronze', 'Argent', 'Or', 'Platine', 'Émeraude'],
    scoringTitle: 'Comment gagner des points',
    sc1: '+1 pt par leçon terminée (≥ 95 %)',
    sc2: '+5 pts par test de chapitre réussi (≥ 95 %)',
    sc3: '+10 pts par examen final réussi (≥ 95 %)',
    sc4: '+1 palier tous les 25 pts (jusqu’à Platine 5)',
    crownsTitle: 'Écus et couronnes par langue',
    crownsBody: 'Chaque langue étudiée possède son propre blason. En complétant les niveaux CECRL (A1 à C2), il évolue du Cuivre au Platine.',
    btnLeaderboard: 'Classements',
    btnStudy: 'Commencer à étudier',
  },
  pt: {
    pageTitle: 'Poliglotta · Ligas de aprendizagem',
    crumb: 'Ligas',
    h1: 'Ligas de aprendizagem',
    lead: 'Cada lição e teste aprovado com pelo menos 95% leva-o através de 5 ligas e 25 graus.',
    sliderLabel: 'Explorar progressão',
    ptsUnit: 'pts',
    yourRank: 'O seu nível local',
    metals: ['Bronze', 'Prata', 'Ouro', 'Platina', 'Esmeralda'],
    scoringTitle: 'Como ganhar pontos',
    sc1: '+1 pt por lição concluída (≥ 95%)',
    sc2: '+5 pts por teste de capítulo aprovado (≥ 95%)',
    sc3: '+10 pts por exame final aprovado (≥ 95%)',
    sc4: '+1 grau a cada 25 pts (até Platina 5)',
    crownsTitle: 'Escudos e coroas por idioma',
    crownsBody: 'Cada idioma estudado tem o seu escudo. Ao concluir níveis QECR (A1–C2), evolui de Cobre até Platina.',
    btnLeaderboard: 'Classificações',
    btnStudy: 'Começar a estudar',
  },
  nl: {
    pageTitle: 'Poliglotta · Leercompetities',
    crumb: 'Competities',
    h1: 'Leercompetities',
    lead: 'Elke les en toets met minimaal 95% brengt je verder door 5 competities en 25 graden.',
    sliderLabel: 'Verken voortgang',
    ptsUnit: 'ptn',
    yourRank: 'Jouw lokale rang',
    metals: ['Brons', 'Zilver', 'Goud', 'Platina', 'Smaragd'],
    scoringTitle: 'Hoe je punten verdient',
    sc1: '+1 pt per voltooide les (≥ 95%)',
    sc2: '+5 ptn per behaalde hoofdstuktoets (≥ 95%)',
    sc3: '+10 ptn per behaald eindexamen (≥ 95%)',
    sc4: '+1 graad per 25 ptn (tot Platina 5)',
    crownsTitle: 'Taalschilden & kronen',
    crownsBody: 'Elke taal die je studeert heeft een eigen schild. Naarmate je ERK-niveaus voltooit (A1–C2), groeit het van Koper naar Platina.',
    btnLeaderboard: 'Klassementen',
    btnStudy: 'Begin met leren',
  },
  pl: {
    pageTitle: 'Poliglotta · Ligi nauki',
    crumb: 'Ligi',
    h1: 'Ligi nauki',
    lead: 'Każda lekcja i test zdany na minimum 95% przesuwa Cię przez 5 lig i 25 stopni.',
    sliderLabel: 'Poznaj postęp',
    ptsUnit: 'pkt',
    yourRank: 'Twój lokalny poziom',
    metals: ['Brąz', 'Srebro', 'Złoto', 'Platyna', 'Szmaragd'],
    scoringTitle: 'Jak zdobywać punkty',
    sc1: '+1 pkt za ukończoną lekcję (≥ 95%)',
    sc2: '+5 pkt za zdany test rozdziału (≥ 95%)',
    sc3: '+10 pkt za zdany egzamin końcowy (≥ 95%)',
    sc4: '+1 stopień co 25 pkt (do Platyna 5)',
    crownsTitle: 'Tarcze i korony języków',
    crownsBody: 'Każdy język nauki ma własną tarczę. Wraz z poziomami CEFR (A1–C2) ewoluuje od Miedzi do Platyny.',
    btnLeaderboard: 'Rankingi',
    btnStudy: 'Zacznij naukę',
  },
  ru: {
    pageTitle: 'Poliglotta · Лиги обучения',
    crumb: 'Лиги',
    h1: 'Лиги обучения',
    lead: 'Каждый урок и тест с результатом от 95% продвигает вас через 5 лиг и 25 рангов.',
    sliderLabel: 'Шкала прогресса',
    ptsUnit: 'б.',
    yourRank: 'Ваш локальный ранг',
    metals: ['Бронза', 'Серебро', 'Золото', 'Платина', 'Изумруд'],
    scoringTitle: 'Как начисляются баллы',
    sc1: '+1 балл за пройденный урок (≥ 95%)',
    sc2: '+5 баллов за тест главы (≥ 95%)',
    sc3: '+10 баллов за итоговый экзамен (≥ 95%)',
    sc4: '+1 ранг каждые 25 баллов (до Платины 5)',
    crownsTitle: 'Щиты и короны языков',
    crownsBody: 'Каждый изучаемый язык получает свой щит. По мере завершения уровней CEFR (A1–C2) он развивается от Меди до Платины.',
    btnLeaderboard: 'Рейтинги',
    btnStudy: 'Начать обучение',
  },
  tr: {
    pageTitle: 'Poliglotta · Öğrenme ligleri',
    crumb: 'Ligler',
    h1: 'Öğrenme ligleri',
    lead: '%95 ve üzeriyle geçilen her ders ve test sizi 5 lig ve 25 derece boyunca ilerletir.',
    sliderLabel: 'İlerlemeyi keşfet',
    ptsUnit: 'pt',
    yourRank: 'Yerel derecen',
    metals: ['Bronz', 'Gümüş', 'Altın', 'Platin', 'Zümrüt'],
    scoringTitle: 'Puan nasıl kazanılır',
    sc1: 'Tamamlanan her ders için +1 pt (≥ %95)',
    sc2: 'Geçilen her bölüm testi için +5 pt (≥ %95)',
    sc3: 'Geçilen her final sınavı için +10 pt (≥ %95)',
    sc4: 'Her 25 pt’de +1 derece (Platin 5’e kadar)',
    crownsTitle: 'Dil kalkanları ve taçlar',
    crownsBody: 'Çalıştığınız her dilin kendi kalkanı vardır. CEFR seviyelerini (A1–C2) tamamladıkça Bakır’dan Platin’e yükselir.',
    btnLeaderboard: 'Sıralamalar',
    btnStudy: 'Çalışmaya başla',
  },
  ar: {
    pageTitle: 'Poliglotta · دوريات التعلم',
    crumb: 'الدوريات',
    h1: 'دوريات التعلم',
    lead: 'كل درس واختبار تجتازه بنسبة 95% فأكثر يرفعك عبر 5 دوريات و25 درجة.',
    sliderLabel: 'استكشف التقدم',
    ptsUnit: 'نقطة',
    yourRank: 'مستواك المحلي',
    metals: ['برونز', 'فضة', 'ذهب', 'بلاتين', 'زمرد'],
    scoringTitle: 'كيف تُكتسب النقاط',
    sc1: '+1 نقطة لكل درس مكتمل (≥ 95%)',
    sc2: '+5 نقاط لكل اختبار فصل ناجح (≥ 95%)',
    sc3: '+10 نقاط لكل امتحان نهائي ناجح (≥ 95%)',
    sc4: '+1 درجة كل 25 نقطة (حتى بلاتين 5)',
    crownsTitle: 'دروع وتيجان اللغات',
    crownsBody: 'لكل لغة تدرسها درع خاص. كلما أنهيت مستويات CEFR (A1–C2)، يتطور من النحاس إلى البلاتين.',
    btnLeaderboard: 'لوحة المتصدرين',
    btnStudy: 'ابدأ الدراسة',
  },
  hi: {
    pageTitle: 'Poliglotta · सीखने की लीग',
    crumb: 'लीग',
    h1: 'सीखने की लीग',
    lead: '95% या अधिक से उत्तीर्ण हर पाठ और परीक्षा आपको 5 लीग और 25 स्तरों में आगे बढ़ाती है।',
    sliderLabel: 'प्रगति देखें',
    ptsUnit: 'अंक',
    yourRank: 'आपका स्थानीय स्तर',
    metals: ['कांस्य', 'रजत', 'स्वर्ण', 'प्लैटिनम', 'पन्ना'],
    scoringTitle: 'अंक कैसे मिलते हैं',
    sc1: 'हर पूर्ण पाठ पर +1 अंक (≥ 95%)',
    sc2: 'हर अध्याय परीक्षा पर +5 अंक (≥ 95%)',
    sc3: 'हर अंतिम परीक्षा पर +10 अंक (≥ 95%)',
    sc4: 'हर 25 अंक पर +1 स्तर (प्लैटिनम 5 तक)',
    crownsTitle: 'भाषा शील्ड और मुकुट',
    crownsBody: 'आपकी हर भाषा की अपनी शील्ड होती है। CEFR स्तर (A1–C2) पूरा करने पर यह तांबे से प्लैटिनम तक बढ़ती है।',
    btnLeaderboard: 'लीडरबोर्ड',
    btnStudy: 'पढ़ाई शुरू करें',
  },
  ja: {
    pageTitle: 'Poliglotta · 学習リーグ',
    crumb: 'リーグ',
    h1: '学習リーグ',
    lead: '95%以上で合格したレッスンとテストごとに、5つのリーグ・全25ランクを進めます。',
    sliderLabel: '進行状況を確認',
    ptsUnit: 'pt',
    yourRank: '現在のローカルランク',
    metals: ['ブロンズ', 'シルバー', 'ゴールド', 'プラチナ', 'エメラルド'],
    scoringTitle: 'ポイントの獲得方法',
    sc1: '完了レッスンごとに +1 pt（≥ 95%）',
    sc2: '章テスト合格ごとに +5 pt（≥ 95%）',
    sc3: '最終試験合格ごとに +10 pt（≥ 95%）',
    sc4: '25 pt ごとに +1 ランク（プラチナ 5 まで）',
    crownsTitle: '言語シールドと王冠',
    crownsBody: '学習中の各言語に固有のシールドが表示されます。CEFR（A1〜C2）を完了すると銅からプラチナへ進化します。',
    btnLeaderboard: 'ランキング',
    btnStudy: '学習を始める',
  },
  ko: {
    pageTitle: 'Poliglotta · 학습 리그',
    crumb: '리그',
    h1: '학습 리그',
    lead: '95% 이상으로 통과한 모든 레슨과 테스트는 5개 리그와 25개 등급을 올립니다.',
    sliderLabel: '진행도 탐색',
    ptsUnit: 'pt',
    yourRank: '내 로컬 등급',
    metals: ['브론즈', '실버', '골드', '플래티넘', '에메랄드'],
    scoringTitle: '포인트 획득 방법',
    sc1: '완료 레슨당 +1 pt (≥ 95%)',
    sc2: '챕터 테스트 통과당 +5 pt (≥ 95%)',
    sc3: '최종 시험 통과당 +10 pt (≥ 95%)',
    sc4: '25 pt마다 +1 등급 (플래티넘 5까지)',
    crownsTitle: '언어 방패와 왕관',
    crownsBody: '학습 중인 언어마다 고유한 국기 방패가 표시됩니다. CEFR(A1~C2)을 완료하면 구리에서 플래티넘으로 진화합니다.',
    btnLeaderboard: '순위표',
    btnStudy: '학습 시작하기',
  },
  zh: {
    pageTitle: 'Poliglotta · 学习联赛',
    crumb: '联赛',
    h1: '学习联赛',
    lead: '每完成一节课程或通过一次测验（≥ 95%），即可在 5 个联赛和 25 个等级中晋升。',
    sliderLabel: '探索晋升进度',
    ptsUnit: '分',
    yourRank: '你的本地等级',
    metals: ['青铜', '白银', '黄金', '铂金', '翡翠'],
    scoringTitle: '如何获得积分',
    sc1: '每完成一课 +1 分（≥ 95%）',
    sc2: '每通过一章测验 +5 分（≥ 95%）',
    sc3: '每通过一次期末考试 +10 分（≥ 95%）',
    sc4: '每累计 25 分升 1 级（最高铂金 5）',
    crownsTitle: '语言徽章与皇冠',
    crownsBody: '每门正在学习的语言都有专属旗帜徽章，完成 CEFR 等级（A1–C2）后将从铜阶进化至铂金。',
    btnLeaderboard: '排行榜',
    btnStudy: '开始学习',
  },
}

const PAGE_CSS = `
.lg-wrap { max-width: 60rem; margin: 0 auto; padding: 1.25rem 0 3rem; display: grid; gap: 1.5rem; }
.lg-hero { text-align: center; display: grid; gap: 0.5rem; justify-items: center; }
.lg-hero h1 { font: normal clamp(2rem, 4.4vw, 3rem)/1.08 var(--font-serif); margin: 0; letter-spacing: -0.025em; }
.lg-hero p { margin: 0; color: var(--muted); max-width: 44rem; font-size: 1rem; line-height: 1.55; }
.lg-panel { background: var(--card); border: 1px solid var(--rule); border-radius: 0.9rem; padding: 1.4rem 1.5rem; display: grid; gap: 1.15rem; }
.lg-readout { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 0.75rem; }
.lg-readout-badge { display: inline-flex; align-items: center; gap: 0.7rem; }
.lg-readout-badge strong { font: normal 1.45rem/1.1 var(--font-serif); color: var(--ink); }
.lg-readout-meta { color: var(--muted); font: 600 0.88rem/1.2 var(--font-mono); }
.lg-track { display: grid; grid-template-columns: repeat(5, minmax(0, 1fr)); gap: 0.75rem; }
.lg-tier { --tier-c: #b46945; display: flex; flex-direction: column; align-items: center; gap: 0.5rem; padding: 1rem 0.65rem; border-radius: 0.8rem; border: 1px solid var(--rule); background: var(--surface); color: var(--ink); cursor: pointer; font: inherit; transition: border-color 0.16s, transform 0.14s, background 0.16s; }
.lg-tier[data-tier="0"] { --tier-c: #b8734d; }
.lg-tier[data-tier="1"] { --tier-c: #94a3b8; }
.lg-tier[data-tier="2"] { --tier-c: #eab308; }
.lg-tier[data-tier="3"] { --tier-c: #38bdf8; }
.lg-tier[data-tier="4"] { --tier-c: #10b981; }
.lg-count { font: 600 0.72rem/1.1 var(--font-mono); color: var(--muted); min-height: 0.9rem; }
.lg-tier:hover { border-color: var(--tier-c); transform: translateY(-2px); }
.lg-tier.is-active { border-color: var(--tier-c); background: color-mix(in srgb, var(--tier-c) 12%, var(--card)); box-shadow: 0 0 0 2px color-mix(in srgb, var(--tier-c) 35%, transparent); }
.lg-shield { width: 2.5rem; height: 2.5rem; color: var(--tier-c); }
.lg-tier strong { font: 650 0.96rem/1.2 var(--font-sans); }
.lg-tier small { font: 500 0.76rem/1.2 var(--font-mono); color: var(--muted); }
.lg-pips { display: inline-flex; gap: 0.28rem; margin-top: 0.1rem; }
.lg-pip { width: 0.52rem; height: 0.52rem; border-radius: 999px; border: 1px solid var(--tier-c); background: transparent; }
.lg-pip.is-on { background: var(--tier-c); }
.lg-slider-box { display: grid; gap: 0.45rem; }
.lg-slider-box label { display: flex; justify-content: space-between; font: 600 0.85rem/1.2 var(--font-sans); color: var(--muted); }
.lg-slider { width: 100%; accent-color: var(--accent); cursor: pointer; }
.lg-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 1rem; }
.lg-card { background: var(--card); border: 1px solid var(--rule); border-radius: 0.85rem; padding: 1.3rem 1.4rem; display: grid; gap: 0.65rem; }
.lg-card h2 { display: flex; align-items: center; gap: 0.55rem; margin: 0; font: normal 1.3rem/1.2 var(--font-serif); }
.lg-card h2 svg { width: 1.15rem; height: 1.15rem; color: var(--ink); flex-shrink: 0; }
.lg-card ul { margin: 0; padding-inline-start: 1.2rem; display: grid; gap: 0.35rem; color: var(--muted); font-size: 0.93rem; line-height: 1.5; }
.lg-card p { margin: 0; color: var(--muted); font-size: 0.94rem; line-height: 1.55; }
.lg-actions { display: flex; flex-wrap: wrap; justify-content: center; gap: 0.75rem; }
.lg-btn { display: inline-flex; align-items: center; gap: 0.45rem; padding: 0.58rem 1.05rem; border-radius: 0.55rem; border: 1px solid var(--rule); background: var(--surface); color: var(--ink); font: 600 0.9rem/1.2 var(--font-sans); text-decoration: none; transition: border-color 0.14s, color 0.14s; }
.lg-btn:hover { border-color: var(--accent); color: var(--accent); }
.lg-btn.is-primary { background: var(--brand); border-color: var(--brand); color: var(--paper); }
.lg-btn.is-primary:hover { color: var(--paper); filter: brightness(1.08); }
.lg-btn svg { width: 1rem; height: 1rem; flex-shrink: 0; }
@media (max-width: 48rem) {
  .lg-track { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .lg-grid { grid-template-columns: minmax(0, 1fr); }
}
`

const SHIELD_SVG = '<svg class="lg-shield" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 2l8 4v6c0 5-3.5 9-8 10-4.5-1-8-5-8-10V6l8-4z"/><path d="M9 12l2 2 4-4"/></svg>'

export async function exportLeaguesPage(root = '.') {
  const baseDir = resolve(root)
  const outDir = join(baseDir, 'dist', 'leagues')
  await mkdir(outDir, { recursive: true })
  const t = LEAGUES_I18N.it
  const ranges = ['0–124', '125–249', '250–374', '375–499', '500–625+']
  const tiersHtml = ranges
    .map((range, i) => `
      <button type="button" class="lg-tier" data-tier="${i}">
        ${SHIELD_SVG}
        <strong data-lg-metal="${i}">${escapeHtml(t.metals[i])}</strong>
        <small>${range}</small>
        <span class="lg-pips" aria-hidden="true">${'<i class="lg-pip"></i>'.repeat(5)}</span>
        <span class="lg-count" data-lg-count="${i}"></span>
      </button>`)
    .join('')

  const bodyHtml = `<div class="lg-wrap" data-localized-page>
    <section class="lg-hero">
      <h1 data-lg="h1">${escapeHtml(t.h1)}</h1>
      <p data-lg="lead">${escapeHtml(t.lead)}</p>
    </section>

    <section class="lg-panel">
      <div class="lg-readout">
        <div class="lg-readout-badge">
          <span class="avatar-ring ring-copper" id="lg-ring">1</span>
          <strong id="lg-current-label">${escapeHtml(t.metals[0])} 1</strong>
        </div>
        <span class="lg-readout-meta" id="lg-current-pts">0 ${escapeHtml(t.ptsUnit)}</span>
      </div>

      <div class="lg-track" id="lg-track">${tiersHtml}</div>

      <div class="lg-slider-box" id="lg-slider-box" hidden>
        <label for="lg-slider"><span data-lg="sliderLabel">${escapeHtml(t.sliderLabel)}</span><span id="lg-slider-val">0 / 625</span></label>
        <input class="lg-slider" id="lg-slider" type="range" min="0" max="625" step="1" value="0">
      </div>
    </section>

    <div class="lg-grid">
      <article class="lg-card">
        <h2>${ICONS.mission}<span data-lg="scoringTitle">${escapeHtml(t.scoringTitle)}</span></h2>
        <ul>
          <li data-lg="sc1">${escapeHtml(t.sc1)}</li>
          <li data-lg="sc2">${escapeHtml(t.sc2)}</li>
          <li data-lg="sc3">${escapeHtml(t.sc3)}</li>
          <li data-lg="sc4">${escapeHtml(t.sc4)}</li>
        </ul>
      </article>
      <article class="lg-card">
        <h2>${ICONS.license}<span data-lg="crownsTitle">${escapeHtml(t.crownsTitle)}</span></h2>
        <p data-lg="crownsBody">${escapeHtml(t.crownsBody)}</p>
      </article>
    </div>

    <div class="lg-actions">
      <a class="lg-btn is-primary" href="../index.html">${ICONS.book}<span data-lg="btnStudy">${escapeHtml(t.btnStudy)}</span></a>
      <a class="lg-btn" href="../leaderboard/index.html">${ICONS.roadmap}<span data-lg="btnLeaderboard">${escapeHtml(t.btnLeaderboard)}</span></a>
    </div>
  </div>`

  const extraScript = `(function () {
    var dict = ${JSON.stringify(LEAGUES_I18N)}
    var cur = dict.it
    var rings = ['ring-bronze', 'ring-silver', 'ring-gold', 'ring-platinum', 'ring-emerald']
    var sliderBox = document.getElementById('lg-slider-box')
    var isLocalHost = location.hostname === '127.0.0.1' || location.hostname === 'localhost' || location.protocol === 'file:'
    if (sliderBox && isLocalHost) sliderBox.hidden = false
    var apiOrigin = isLocalHost ? 'http://127.0.0.1:8791' : 'https://staff.poliglotta.org'
    try {
      var savedOrigin = (localStorage.getItem('polyglotta.apiOrigin') || '').trim()
      if (savedOrigin && /^https?:\\/\\//i.test(savedOrigin)) apiOrigin = savedOrigin.replace(/\\/+$/, '')
    } catch (e) {}
    fetch(apiOrigin + '/api/leagues/stats')
      .then(function (r) { return r.ok ? r.json() : null })
      .then(function (data) {
        if (!data || !Array.isArray(data.tiers)) return
        data.tiers.forEach(function (n, idx) {
          var el = document.querySelector('[data-lg-count="' + idx + '"]')
          if (el) el.textContent = String(Number(n) || 0) + ' 👤'
        })
      })
      .catch(function () {})
    var slider = document.getElementById('lg-slider')
    var ringEl = document.getElementById('lg-ring')
    var labelEl = document.getElementById('lg-current-label')
    var ptsEl = document.getElementById('lg-current-pts')
    var valEl = document.getElementById('lg-slider-val')
    var tiers = Array.from(document.querySelectorAll('.lg-tier'))

    function localPoints() {
      var pts = 0
      function ok(s) {
        var m = String(s || '').match(/^(\\d+)\\s*\\/\\s*(\\d+)$/)
        return Boolean(m && Number(m[2]) > 0 && Number(m[1]) <= Number(m[2]) && Number(m[1]) / Number(m[2]) >= 0.95)
      }
      try {
        for (var i = 0; i < localStorage.length; i++) {
          var k = localStorage.key(i)
          if (!k || !/^polyglotta\\.studio\\.(?:[a-z]{2}\\.)?(a1|a2|b1|b2|c1|c2)\\.v1$/.test(k)) continue
          var st = JSON.parse(localStorage.getItem(k) || 'null')
          if (!st) continue
          var path = JSON.parse(st.version || '[]')
          if (!Array.isArray(path) || !path.length) continue
          var lessons = [...new Set(path.map(function (r) { return r.slug }).filter(Boolean))]
          var chapters = [...new Set(path.map(function (r) { return r.chapter }).filter(Boolean))]
          var passedL = lessons.filter(function (slug) { return ok(st.scores && st.scores[slug]) }).length
          var passedC = chapters.filter(function (ch) { return ok(st.tests && st.tests[ch]) || (Array.isArray(st.testHistory && st.testHistory[ch]) && st.testHistory[ch].some(function (e) { return ok(e.score) })) }).length
          var passedF = ok(st.tests && st.tests.final) || (Array.isArray(st.testHistory && st.testHistory.final) && st.testHistory.final.some(function (e) { return ok(e.score) }))
          pts += passedL + 5 * passedC + 10 * Number(passedF)
        }
      } catch (e) {}
      return Math.min(625, pts)
    }

    function update(points) {
      var p = Math.max(0, Math.min(625, Number(points) || 0))
      var rank = Math.min(24, Math.floor(p / 25))
      var tierIdx = Math.floor(rank / 5)
      var grade = (rank % 5) + 1
      if (slider) slider.value = String(p)
      if (ringEl) {
        ringEl.className = 'avatar-ring ' + rings[tierIdx]
        ringEl.textContent = String(grade)
      }
      if (labelEl) labelEl.textContent = cur.metals[tierIdx] + ' ' + grade
      if (ptsEl) ptsEl.textContent = p + ' ' + cur.ptsUnit
      if (valEl) valEl.textContent = p + ' / 625'
      tiers.forEach(function (btn, idx) {
        btn.classList.toggle('is-active', idx === tierIdx)
        var pips = btn.querySelectorAll('.lg-pip')
        pips.forEach(function (pip, gi) {
          pip.classList.toggle('is-on', idx < tierIdx || (idx === tierIdx && gi < grade))
        })
      })
    }

    function localize(code) {
      cur = dict[code] || dict.it
      document.title = cur.pageTitle
      var crumb = document.querySelector('.crumb-current')
      if (crumb) crumb.textContent = cur.crumb
      document.querySelectorAll('[data-lg]').forEach(function (el) {
        var k = el.getAttribute('data-lg')
        if (Object.hasOwn(cur, k)) el.textContent = cur[k]
      })
      document.querySelectorAll('[data-lg-metal]').forEach(function (el) {
        el.textContent = cur.metals[Number(el.getAttribute('data-lg-metal'))]
      })
      update(slider ? slider.value : 0)
    }

    if (slider) slider.addEventListener('input', function () { update(slider.value) })
    tiers.forEach(function (btn, idx) {
      btn.addEventListener('click', function () { update(idx * 125) })
    })
    window.addEventListener('poliglotta:language', function (e) { localize(e.detail) })
    var startPts = localPoints()
    localize(document.documentElement.lang || 'it')
    update(startPts)
  })()`

  const html = await renderStaticPage({
    baseDir,
    title: t.pageTitle,
    description: 'Leghe e livelli di studio su Poliglotta: come funzionano i punti di apprendimento e revisione, senza pubblicità né manipolazioni.',
    canonicalPath: '/leagues/',
    crumb: t.crumb,
    rootPrefix: '..',
    pageCss: PAGE_CSS,
    bodyHtml,
    extraScript,
  })
  await writeFile(join(outDir, 'index.html'), html)
}
