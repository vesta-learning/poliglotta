import { MISSING_LABEL_I18N } from '../ui/locales-meta.js'

const labels = {
  en: ['Downloads','Repository & Contributing','Repository Organization','Contributing via Pull Request','lessons','records','Full Corpus','Levels','Coming soon','Download','File','Coverage','Back','Schema','Copy','Copied!','Current level'],
  it: ['Download','Repository e contributi','Organizzazione del repository','Contribuire tramite pull request','lezioni','record','Corpus completo','Livelli','Prossimamente','Scarica','File','Copertura','Indietro','Schema','Copia','Copiato!','Livello attuale'],
  de: ['Downloads','Repository und Mitwirkung','Repository-Struktur','Mitwirkung per Pull Request','Lektionen','Datensätze','Gesamtkorpus','Niveaus','Demnächst','Herunterladen','Datei','Umfang','Zurück','Schema','Kopieren','Kopiert!','Aktuelles Niveau'],
  es: ['Descargas','Repositorio y contribuciones','Organización del repositorio','Contribuir mediante pull request','lecciones','registros','Corpus completo','Niveles','Próximamente','Descargar','Archivo','Cobertura','Atrás','Esquema','Copiar','¡Copiado!','Nivel actual'],
  fr: ['Téléchargements','Dépôt et contributions','Organisation du dépôt','Contribuer par pull request','leçons','enregistrements','Corpus complet','Niveaux','Bientôt','Télécharger','Fichier','Couverture','Retour','Schéma','Copier','Copié !','Niveau actuel'],
  pt: ['Transferências','Repositório e contribuições','Organização do repositório','Contribuir por pull request','lições','registos','Corpus completo','Níveis','Em breve','Transferir','Ficheiro','Cobertura','Voltar','Esquema','Copiar','Copiado!','Nível atual'],
  nl: ['Downloads','Repository en bijdragen','Repositorystructuur','Bijdragen via pull request','lessen','records','Volledig corpus','Niveaus','Binnenkort','Downloaden','Bestand','Dekking','Terug','Schema','Kopiëren','Gekopieerd!','Huidig niveau'],
  pl: ['Pobieranie','Repozytorium i współpraca','Organizacja repozytorium','Współpraca przez pull request','lekcje','rekordy','Pełny korpus','Poziomy','Wkrótce','Pobierz','Plik','Zakres','Wstecz','Schemat','Kopiuj','Skopiowano!','Aktualny poziom'],
  ru: ['Загрузки','Репозиторий и участие','Структура репозитория','Участие через pull request','уроки','записи','Полный корпус','Уровни','Скоро','Скачать','Файл','Охват','Назад','Схема','Копировать','Скопировано!','Текущий уровень'],
  tr: ['İndirmeler','Depo ve katkılar','Depo yapısı','Pull request ile katkı','ders','kayıt','Tam derlem','Seviyeler','Yakında','İndir','Dosya','Kapsam','Geri','Şema','Kopyala','Kopyalandı!','Geçerli seviye'],
  ar: ['التنزيلات','المستودع والمساهمة','تنظيم المستودع','المساهمة بطلب دمج','درس','سجل','المجموعة الكاملة','المستويات','قريبًا','تنزيل','ملف','التغطية','رجوع','المخطط','نسخ','تم النسخ!','المستوى الحالي'],
  hi: ['डाउनलोड','रिपॉज़िटरी और योगदान','रिपॉज़िटरी का संगठन','पुल रिक्वेस्ट से योगदान','पाठ','रिकॉर्ड','पूरा कॉर्पस','स्तर','जल्द आ रहा है','डाउनलोड करें','फ़ाइल','कवरेज','वापस','स्कीमा','कॉपी करें','कॉपी हुआ!','वर्तमान स्तर'],
  ja: ['ダウンロード','リポジトリと貢献','リポジトリの構成','プルリクエストで貢献','レッスン','レコード','全コーパス','レベル','近日公開','ダウンロード','ファイル','収録範囲','戻る','スキーマ','コピー','コピーしました！','現在のレベル'],
  ko: ['다운로드','저장소와 기여','저장소 구성','풀 리퀘스트로 기여','수업','레코드','전체 코퍼스','레벨','출시 예정','다운로드','파일','범위','뒤로','스키마','복사','복사 완료!','현재 레벨'],
  zh: ['下载','仓库与贡献','仓库结构','通过拉取请求贡献','课程','记录','完整语料库','级别','即将推出','下载','文件','覆盖范围','返回','架构','复制','已复制！','当前级别'],
}

const guide = {
 en: ['Source content is plain text and JSON so every edit can be reviewed cleanly in Git:', '— lessons, explanations, and exercise pools.', '— curriculum cards, practice banks, applications, exams, and scenarios.', '— Interface strings for all {n} supported UI languages.', 'Found a typo, an unclear explanation, or want to add a translation?', 'Fork', 'and create a branch.', 'Edit the source files under', 'or', 'Run', 'and the test suite, then open a PR with a clear description.'],
 it: ['I contenuti sorgente sono in testo semplice e JSON, così ogni modifica è verificabile in Git:', '— lezioni, spiegazioni e raccolte di esercizi.', '— schede del programma, esercizi, applicazioni, esami e scenari.', '— stringhe per tutte le {n} lingue dell’interfaccia.', 'Hai trovato un refuso, una spiegazione poco chiara o vuoi aggiungere una traduzione?', 'Crea un fork di', 'e crea un branch.', 'Modifica i file sorgente in', 'o', 'Esegui', 'e i test, poi apri una PR con una descrizione chiara.'],
 de: ['Die Quelldaten liegen als Klartext und JSON vor, damit jede Änderung in Git geprüft werden kann:', '— Lektionen, Erklärungen und Übungssammlungen.', '— Lehrplankarten, Übungen, Anwendungen, Prüfungen und Szenarien.', '— Oberflächentexte für alle {n} unterstützten Sprachen.', 'Einen Tippfehler, eine unklare Erklärung gefunden oder eine Übersetzung hinzufügen?', 'Erstelle einen Fork von', 'und einen Branch.', 'Bearbeite die Quelldateien unter', 'oder', 'Führe', 'und die Tests aus, dann öffne einen PR mit klarer Beschreibung.'],
 es: ['El contenido fuente está en texto plano y JSON para revisar cada cambio en Git:', '— lecciones, explicaciones y bancos de ejercicios.', '— fichas curriculares, prácticas, aplicaciones, exámenes y escenarios.', '— textos de interfaz para los {n} idiomas admitidos.', '¿Encontraste una errata, una explicación poco clara o quieres añadir una traducción?', 'Crea un fork de', 'y crea una rama.', 'Edita los archivos fuente en', 'o', 'Ejecuta', 'y las pruebas; después abre una PR con una descripción clara.'],
 fr: ['Le contenu source est en texte brut et JSON afin de permettre la révision de chaque modification dans Git :', '— leçons, explications et banques d’exercices.', '— fiches de programme, exercices, applications, examens et scénarios.', '— textes d’interface pour les {n} langues prises en charge.', 'Une faute, une explication peu claire ou une traduction à ajouter ?', 'Créez un fork de', 'et créez une branche.', 'Modifiez les fichiers sources dans', 'ou', 'Exécutez', 'et les tests, puis ouvrez une PR avec une description claire.'],
 pt: ['O conteúdo fonte está em texto simples e JSON para permitir a revisão de cada alteração no Git:', '— lições, explicações e bancos de exercícios.', '— fichas curriculares, práticas, aplicações, exames e cenários.', '— textos da interface para os {n} idiomas suportados.', 'Encontrou um erro, uma explicação pouco clara ou quer adicionar uma tradução?', 'Crie um fork de', 'e crie um ramo.', 'Edite os ficheiros fonte em', 'ou', 'Execute', 'e os testes, depois abra uma PR com uma descrição clara.'],
 nl: ['De broninhoud bestaat uit platte tekst en JSON, zodat elke wijziging in Git kan worden beoordeeld:', '— lessen, uitleg en oefenverzamelingen.', '— leerplankaarten, oefeningen, toepassingen, examens en scenario’s.', '— interfaceteksten voor alle {n} ondersteunde talen.', 'Een typefout of onduidelijke uitleg gevonden, of een vertaling toevoegen?', 'Maak een fork van', 'en maak een branch.', 'Bewerk de bronbestanden in', 'of', 'Voer', 'en de tests uit en open daarna een PR met een duidelijke beschrijving.'],
 pl: ['Treści źródłowe są zapisane jako zwykły tekst i JSON, dzięki czemu każdą zmianę można przejrzeć w Git:', '— lekcje, objaśnienia i zbiory ćwiczeń.', '— karty programu, ćwiczenia, zastosowania, egzaminy i scenariusze.', '— teksty interfejsu dla wszystkich {n} obsługiwanych języków.', 'Znalazłeś literówkę, niejasne wyjaśnienie lub chcesz dodać tłumaczenie?', 'Utwórz fork', 'i utwórz gałąź.', 'Edytuj pliki źródłowe w', 'lub', 'Uruchom', 'i testy, następnie otwórz PR z jasnym opisem.'],
 ru: ['Исходные материалы хранятся в виде текста и JSON, чтобы каждое изменение можно было проверить в Git:', '— уроки, объяснения и сборники упражнений.', '— карточки программы, упражнения, применения, экзамены и сценарии.', '— строки интерфейса для всех {n} поддерживаемых языков.', 'Нашли опечатку, непонятное объяснение или хотите добавить перевод?', 'Создайте форк', 'и создайте ветку.', 'Измените исходные файлы в', 'или', 'Запустите', 'и тесты, затем откройте PR с понятным описанием.'],
 tr: ['Kaynak içerik düz metin ve JSON biçimindedir; böylece her değişiklik Git’te incelenebilir:', '— dersler, açıklamalar ve alıştırma havuzları.', '— müfredat kartları, alıştırmalar, uygulamalar, sınavlar ve senaryolar.', '— desteklenen {n} arayüz dilinin metinleri.', 'Yazım hatası, anlaşılmayan açıklama buldunuz veya çeviri eklemek mi istiyorsunuz?', 'Şu depoyu çatallayın:', 've bir dal oluşturun.', 'Kaynak dosyaları şu dizinlerde düzenleyin:', 'veya', 'Çalıştırın:', 've testleri çalıştırın, ardından açık bir açıklamayla PR açın.'],
 ar: ['المحتوى المصدري نص عادي وJSON لتسهيل مراجعة كل تعديل في Git:', '— الدروس والشروحات ومجموعات التمارين.', '— بطاقات المنهج والتمارين والتطبيقات والامتحانات والسيناريوهات.', '— نصوص الواجهة لجميع اللغات المدعومة وعددها {n}.', 'هل وجدت خطأ مطبعيًا أو شرحًا غير واضح أو تريد إضافة ترجمة؟', 'أنشئ نسخة متفرعة من', 'وأنشئ فرعًا.', 'حرّر الملفات المصدرية في', 'أو', 'شغّل', 'ومجموعة الاختبارات، ثم افتح طلب دمج بوصف واضح.'],
 hi: ['स्रोत सामग्री सादे टेक्स्ट और JSON में है ताकि हर बदलाव की Git में समीक्षा हो सके:', '— पाठ, व्याख्याएँ और अभ्यास संग्रह।', '— पाठ्यक्रम कार्ड, अभ्यास, अनुप्रयोग, परीक्षाएँ और परिदृश्य।', '— सभी {n} समर्थित इंटरफ़ेस भाषाओं के टेक्स्ट।', 'कोई टाइपो, अस्पष्ट व्याख्या मिली या अनुवाद जोड़ना चाहते हैं?', 'फ़ोर्क करें:', 'और एक शाखा बनाएँ।', 'इनमें स्रोत फ़ाइलें संपादित करें:', 'या', 'चलाएँ:', 'और टेस्ट चलाकर स्पष्ट विवरण के साथ PR खोलें।'],
 ja: ['ソースはプレーンテキストとJSONで、Gitですべての変更を確認できます。', '— レッスン、解説、練習問題集。', '— カリキュラムカード、練習問題、応用、試験、シナリオ。', '— 対応する全{n}言語のUIテキスト。', '誤字や分かりにくい説明を見つけた、または翻訳を追加したいですか？', 'フォークするリポジトリ：', 'からブランチを作成します。', '次のソースファイルを編集します：', 'または', '実行します：', 'とテストを実行し、明確な説明を添えてPRを作成します。'],
 ko: ['소스 콘텐츠는 일반 텍스트와 JSON으로 작성되어 모든 변경 사항을 Git에서 검토할 수 있습니다.', '— 수업, 설명 및 연습 문제 모음.', '— 교육과정 카드, 연습 문제, 응용, 시험 및 시나리오.', '— 지원되는 {n}개 UI 언어의 인터페이스 문구.', '오타나 불분명한 설명을 발견했거나 번역을 추가하고 싶으신가요?', '다음 저장소를 포크하세요:', '그리고 브랜치를 만드세요.', '다음 위치의 소스 파일을 수정하세요:', '또는', '실행하세요:', '와 테스트를 실행한 다음 명확한 설명을 포함해 PR을 여세요.'],
 zh: ['源内容使用纯文本和 JSON，以便在 Git 中清晰审查每项修改：', '— 课程、解释和练习题库。', '— 课程卡片、练习库、应用、考试和场景。', '— 所有 {n} 种受支持界面语言的文本。', '发现错字、解释不清晰，或者想添加翻译？', '派生仓库', '并创建分支。', '编辑以下位置的源文件：', '或', '运行', '和测试套件，然后创建带有清晰说明的 PR。'],
}

const schema = {
  en: ["Open Dataset · Schema v1", "Full Corpus JSON", "Full SQLite Dump", "JSON Schema", "SQLite Table Schema", "Table", "Key columns", "(includes", "Open with", ", then run", "All available levels, lessons, exercises and interface languages in one versioned JSON file.", "Normalized SQLite 3 database (meta.schema_version = 1) for sqlite3, DB Browser, Python or Datasette.", "Dataset not yet available"],
  it: ["Dataset aperto · Schema v1", "Corpus completo in JSON", "Database SQLite completo", "Schema JSON", "Schema delle tabelle SQLite", "Tabella", "Colonne principali", "(include", "Apri con", ", poi esegui", "Tutti i livelli disponibili, le lezioni, gli esercizi e le lingue dell’interfaccia in un unico file JSON con versione.", "Database SQLite 3 normalizzato (meta.schema_version = 1), pronto per sqlite3, DB Browser, Python e Datasette.", "Dataset non ancora disponibile"],
  fr: ["Données ouvertes · Schéma v1", "Corpus complet en JSON", "Base SQLite complète", "Schéma JSON", "Schéma des tables SQLite", "Table", "Colonnes principales", "(inclut", "Ouvrez avec", ", puis exécutez", "Tous les niveaux disponibles, cours, exercices et langues de l’interface dans un fichier JSON versionné.", "Base SQLite 3 normalisée (meta.schema_version = 1) pour sqlite3, DB Browser, Python ou Datasette.", "Données indisponibles pour le moment"],
  de: ["Offener Datensatz · Schema v1", "Gesamtkorpus als JSON", "Vollständige SQLite-Datenbank", "JSON-Schema", "SQLite-Tabellenschema", "Tabelle", "Wichtige Spalten", "(enthält", "Öffnen mit", ", dann ausführen", "Alle verfügbaren Stufen, Lektionen, Übungen und Oberflächensprachen in einer versionierten JSON-Datei.", "Normalisierte SQLite-3-Datenbank (meta.schema_version = 1) für sqlite3, DB Browser, Python oder Datasette.", "Datensatz noch nicht verfügbar"],
  es: ["Datos abiertos · Esquema v1", "Corpus completo en JSON", "Base SQLite completa", "Esquema JSON", "Esquema de tablas SQLite", "Tabla", "Columnas principales", "(incluye", "Abre con", " y ejecuta", "Todos los niveles disponibles, lecciones, ejercicios e idiomas de la interfaz en un archivo JSON con versión.", "Base SQLite 3 normalizada (meta.schema_version = 1) para sqlite3, DB Browser, Python o Datasette.", "Datos aún no disponibles"],
  pt: ["Dados abertos · Esquema v1", "Corpus completo em JSON", "Base SQLite completa", "Esquema JSON", "Esquema das tabelas SQLite", "Tabela", "Colunas principais", "(inclui", "Abra com", " e depois execute", "Todos os níveis disponíveis, lições, exercícios e idiomas da interface num ficheiro JSON com versão.", "Base SQLite 3 normalizada (meta.schema_version = 1) para sqlite3, DB Browser, Python ou Datasette.", "Dados ainda indisponíveis"],
  nl: ["Open gegevens · Schema v1", "Volledig corpus in JSON", "Volledige SQLite-database", "JSON-schema", "SQLite-tabelschema", "Tabel", "Belangrijkste kolommen", "(bevat", "Open met", " en voer daarna uit", "Alle beschikbare niveaus, lessen, oefeningen en interfacetalen in één JSON-bestand met versiebeheer.", "Genormaliseerde SQLite 3-database (meta.schema_version = 1) voor sqlite3, DB Browser, Python of Datasette.", "Gegevens nog niet beschikbaar"],
  pl: ["Otwarte dane · Schemat v1", "Pełny korpus w JSON", "Pełna baza SQLite", "Schemat JSON", "Schemat tabel SQLite", "Tabela", "Główne kolumny", "(zawiera", "Otwórz za pomocą", ", a następnie wykonaj", "Wszystkie dostępne poziomy, lekcje, ćwiczenia i języki interfejsu w jednym wersjonowanym pliku JSON.", "Znormalizowana baza SQLite 3 (meta.schema_version = 1) dla sqlite3, DB Browser, Python lub Datasette.", "Dane jeszcze niedostępne"],
  ru: ["Открытые данные · Схема v1", "Полный корпус в JSON", "Полная база SQLite", "Схема JSON", "Схема таблиц SQLite", "Таблица", "Основные столбцы", "(включает", "Откройте с помощью", ", затем выполните", "Все доступные уровни, уроки, упражнения и языки интерфейса в одном файле JSON с номером версии.", "Нормализованная база SQLite 3 (meta.schema_version = 1) для sqlite3, DB Browser, Python или Datasette.", "Данные пока недоступны"],
  tr: ["Açık veri · Şema v1", "Tam derlem JSON", "Tam SQLite veritabanı", "JSON şeması", "SQLite tablo şeması", "Tablo", "Temel sütunlar", "(içerir", "Şununla açın", ", ardından çalıştırın", "Tüm seviyeler, dersler, alıştırmalar ve arayüz dilleri tek bir sürümlü JSON dosyasında.", "sqlite3, DB Browser, Python veya Datasette için normalleştirilmiş SQLite 3 veritabanı (meta.schema_version = 1).", "Veri henüz yok"],
  ar: ["بيانات مفتوحة · المخطط v1", "المجموعة الكاملة بصيغة JSON", "قاعدة SQLite الكاملة", "مخطط JSON", "مخطط جداول SQLite", "الجدول", "الأعمدة الرئيسية", "(يتضمن", "افتح باستخدام", "، ثم نفّذ", "كل المستويات والدروس والتمارين ولغات الواجهة المتاحة في ملف JSON واحد برقم إصدار.", "قاعدة بيانات SQLite 3 مُطبّعة (meta.schema_version = 1) للاستخدام مع sqlite3 أو DB Browser أو Python أو Datasette.", "البيانات غير متاحة بعد"],
  hi: ["खुला डेटासेट · स्कीमा v1", "पूरा संग्रह JSON में", "पूरा SQLite डेटाबेस", "JSON स्कीमा", "SQLite तालिका स्कीमा", "तालिका", "मुख्य कॉलम", "(शामिल है", "इससे खोलें", ", फिर चलाएँ", "सभी उपलब्ध स्तर, पाठ, अभ्यास और इंटरफ़ेस भाषाएँ एक संस्करणयुक्त JSON फ़ाइल में।", "sqlite3, DB Browser, Python या Datasette के लिए सामान्यीकृत SQLite 3 डेटाबेस (meta.schema_version = 1)।", "डेटासेट अभी उपलब्ध नहीं है"],
  ja: ["オープンデータ · スキーマ v1", "全コーパス JSON", "SQLite データベース全体", "JSON スキーマ", "SQLite テーブル定義", "テーブル", "主な列", "(含む", "次のコマンドで開く", "、続けて実行", "全レベルのレッスン、練習問題、表示言語をバージョン付きの JSON ファイルにまとめました。", "sqlite3、DB Browser、Python、Datasette 用の正規化済み SQLite 3 データベース (meta.schema_version = 1)。", "データは準備中です"],
  ko: ["공개 데이터 · 스키마 v1", "전체 말뭉치 JSON", "전체 SQLite 데이터베이스", "JSON 스키마", "SQLite 테이블 스키마", "테이블", "주요 열", "(포함", "다음 명령으로 열기", ", 이어서 실행", "모든 레벨, 수업, 연습 문제와 화면 언어를 버전 정보가 있는 JSON 파일 하나에 담았습니다.", "sqlite3, DB Browser, Python 또는 Datasette용 정규화된 SQLite 3 데이터베이스(meta.schema_version = 1).", "데이터 준비 중"],
  zh: ["开放数据集 · 架构 v1", "完整语料库 JSON", "完整 SQLite 数据库", "JSON 架构", "SQLite 表结构", "表", "主要列", "(包含", "使用以下命令打开", "，然后运行", "所有可用级别、课程、练习和界面语言都在一个带版本号的 JSON 文件中。", "适用于 sqlite3、DB Browser、Python 或 Datasette 的规范化 SQLite 3 数据库 (meta.schema_version = 1)。", "数据集尚未提供"],
}

export const DOWNLOAD_LANGUAGE_SCRIPT = `(function () {
  var labels = ${JSON.stringify(labels)}
  var guide = ${JSON.stringify(guide)}
  var missing = ${JSON.stringify(MISSING_LABEL_I18N)}
  var course = document.querySelector('main').dataset.course
  var schema = ${JSON.stringify(schema)}
  var walker = document.createTreeWalker(document.querySelector('main'), NodeFilter.SHOW_TEXT)
  var nodes = []
  while (walker.nextNode()) {
    var node = walker.currentNode
    if (!node.parentElement.closest('code, pre, svg, .dl-size, .dl-hash code, .dl-level, [data-copy-code]') && /[a-zA-Z]/.test(node.data)) nodes.push([node, node.data])
  }
  var crumb = document.querySelector('.crumb-current')
  nodes.push([crumb.firstChild, crumb.textContent])
  window.addEventListener('poliglotta:language', function (event) {
    var locale = event.detail
    document.querySelectorAll('.dl-translation-missing').forEach(function (badge) { badge.remove() })
    var translations = labels[locale]
    document.querySelectorAll('[data-copy-code]').forEach(function (button) {
      button.dataset.copyLabel = translations[14]
      button.dataset.copiedLabel = translations[15]
      button.setAttribute('aria-label', button.classList.contains('is-copied') ? translations[15] : translations[14])
    })
    var names = new Intl.DisplayNames([locale], {type:'language'})
    function courseName(code) {
      var name = names.of(code)
      return name[0].toLocaleUpperCase(locale) + name.slice(1)
    }
    document.title = 'Poliglotta · ' + courseName(course) + ' · ' + translations[0]
    document.querySelector('.dl-course-select').setAttribute('aria-label',translations[0]+' · '+courseName(course))
    document.querySelectorAll('.dl-course-select option').forEach(function (option) {
      var code = option.textContent.includes('🇬🇧') ? 'en' : 'de'
      option.textContent = (code === 'en' ? '🇬🇧 ' : '🇩🇪 ') + courseName(code)
    })
    nodes.forEach(function (entry) {
      var node = entry[0], original = entry[1]
      node.data = original
      if (locale === 'en') return
      var trimmed = original.trim()
      var schemaIndex = schema.en.indexOf(trimmed)
      if (trimmed.startsWith('All available ')) schemaIndex = 10
      if (trimmed.startsWith('Normalized SQLite 3')) schemaIndex = 11
      if (trimmed.startsWith('Dataset not yet available for ')) schemaIndex = 12
      if (schemaIndex >= 0) { node.data = original.replace(trimmed, schema[locale][schemaIndex]); return }
      var normalized = trimmed.replace(/^[, ]+|[, ]+$/g, '')
      var uiCount = normalized.match(/all (\\d+) supported UI languages/)
      var guideIndex = guide.en.indexOf(uiCount ? normalized.replace(uiCount[1], '{n}') : normalized)
      if (guideIndex >= 0) {
        var translated = guide[locale][guideIndex]
        if (uiCount) translated = translated.replace('{n}', uiCount[1])
        node.data = original.replace(normalized, translated)
        return
      }
      var index = labels.en.indexOf(trimmed)
      if (index >= 0) { node.data = original.replace(trimmed, translations[index]); return }
      if (/^[\\d,]+ lessons · [\\d,]+ records$/.test(trimmed)) {
        var counts = trimmed.match(/[\\d,]+/g).map(function (value) { return Number(value.replaceAll(',', '')) })
        var format = new Intl.NumberFormat(locale)
        node.data = format.format(counts[0]) + ' ' + translations[4] + ' · ' + format.format(counts[1]) + ' ' + translations[5]; return
      }
      if (/^Download /.test(trimmed)) { node.data = original.replace('Download', translations[9]); return }
      if (/Schema ↻|← Back| · Downloads$/.test(trimmed)) {
        node.data = original.replace('Schema', translations[13]).replace('Back', translations[12]).replace('Downloads', translations[0]).replace('English', courseName('en')).replace('German', courseName('de')); return
      }
      if (/^(JSON|SQLite 3|SHA-256|sha256|v1|github.com\\/vesta-learning\\/poliglotta)$/.test(trimmed)) return
      if (trimmed === '· sha256') return
      var anchor = document.createElement('a')
      anchor.className = 'dl-translation-missing missing'
      anchor.href = document.querySelector('.footer-link[href*="contribute/"]').href
      anchor.setAttribute('aria-haspopup','dialog')
      anchor.dataset.source = trimmed
      var key = Array.from(trimmed).reduce(function(h,c){return Math.imul(h ^ c.codePointAt(0),16777619)},2166136261)
      anchor.dataset.target = 'ui.downloads.' + course + '.' + (key >>> 0).toString(36)
      anchor.textContent = '⚠ ' + missing[locale] + ' · ' + locale.toUpperCase()
      var parent = node.parentElement
      var container = parent.closest('button, a') || parent
      container.after(anchor)
    })
  })
})()`
