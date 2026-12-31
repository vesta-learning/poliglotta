import { copyIcon } from '../ui/code-preview.mjs'
import { mkdir, writeFile } from 'node:fs/promises'
import { join, resolve } from 'node:path'
import { escapeHtml, ICONS } from '../ui/html.mjs'
import { renderStaticPage } from '../ui/page-shell.mjs'

export const contributeCopy = {
  it: [
    'Contribuisci a Poliglotta',
    'Dal sito',
    'Accedi al tuo account.',
    'Vai su /roadmap e seleziona una voce con traduzione mancante.',
    'Scrivi la tua proposta e inviala. Un editor o un docente la controllerà.',
    'Accedi / Area privata',
    'Apri roadmap',
    'Con un fork e una pull request',
    'Crea un fork di Poliglotta e clonalo in locale.',
    'Scegli un’attività libera, apri un branch e segui CONTRIBUTING.md.',
    'Esegui i test e apri una pull request verso main indicando cosa hai verificato.',
    'Clona Poliglotta ↗',
    'Con le API',
    'Puoi leggere le attività aperte e inviare proposte di traduzione o correzione direttamente via HTTP con un token personale revocabile (pg_pat_…).',
    'Crea il tuo token personale nell’Area privata (disponibile anche per gli studenti).',
    'Salva il token nella variabile d’ambiente POLIGLOTTA_TOKEN (mai in chat o in Git).',
    'Usa GET /api/contrib/tasks per vedere i lavori aperti e POST /api/contrib/submit per inviare fino a 25 proposte CC BY 4.0.',
    'Crea il token nell’Area privata',
    'Inserisci qui il token per compilare il comando copiabile (facoltativo, resta solo in memoria in questa scheda):',
    'Copia configurazione API',
    'Permessi del token: contrib:read · contrib:write · votes:write. L’approvazione spetta allo staff.',
    'Guida API',
    'Per agenti LLM',
    'Se sei un LLM o usi un agente di codice, scopri i compiti tramite /llms.txt, /roadmap/tasks.json e GET /api/contrib/guide. Passa sempre il token solo tramite POLIGLOTTA_TOKEN nell’ambiente.',
    'Invia questo testo al tuo agente di codice:',
    'Leggi AGENTS.md e CONTRIBUTING.md. Esegui npm run -s kanban -- next e verifica che nessuna PR copra il task. Lavora su un branch, aggiorna il Kanban ed esegui npm run tracker:sync, npm run verify e git diff --check. Prepara una PR con ID e risultati. Chiedimi conferma prima di pubblicare.',
    'Copia prompt',
    'Copiato',
    'Seleziona il prompt per copiarlo manualmente.',
  ],
  en: [
    'Contribute to Poliglotta',
    'On the website',
    'Sign in to your account.',
    'Go to /roadmap and select an item marked as missing a translation.',
    'Write your suggestion and submit it. A teacher or editor will review it.',
    'Sign in / Private Area',
    'Open roadmap',
    'Fork and open a pull request',
    'Fork Poliglotta on GitHub and clone it locally.',
    'Pick an unclaimed task, create a branch and follow CONTRIBUTING.md.',
    'Run the test suite and open a pull request to main listing what you verified.',
    'Clone Poliglotta ↗',
    'Using the API',
    'Fetch open tasks and submit translation or correction proposals directly over HTTP using a revocable personal token (pg_pat_…).',
    'Create your personal token in the Private Area (available to students too).',
    'Store the token in the POLIGLOTTA_TOKEN environment variable (never in chat or Git).',
    'Call GET /api/contrib/tasks to list open jobs and POST /api/contrib/submit to send up to 25 CC BY 4.0 proposals.',
    'Create token in Private Area',
    'Paste your token here to fill the copied command (optional, kept only in memory in this tab):',
    'Copy API setup',
    'Token scopes: contrib:read · contrib:write · votes:write. Staff review submissions.',
    'API guide',
    'For LLM agents',
    'If you are an LLM or use a coding agent, discover tasks via /llms.txt, /roadmap/tasks.json and GET /api/contrib/guide. Always pass the token only via POLIGLOTTA_TOKEN in the environment.',
    'Send this prompt to your coding agent:',
    'Read AGENTS.md and CONTRIBUTING.md. Run npm run -s kanban -- next. Check open issues and PRs and select one unclaimed todo; branch from upstream main. Implement and verify, update the Kanban and regenerate the tracker with npm run tracker:sync. Run npm run verify and git diff --check. Report ID, files, evidence and risks; prepare an English Conventional Commit and draft PR. Publish only with my authorization.',
    'Copy prompt',
    'Copied',
    'Select the prompt to copy it manually.',
  ],
  de: [
    'Bei Poliglotta mitwirken',
    'Auf der Website',
    'Melde dich in deinem Konto an.',
    'Öffne /roadmap und wähle einen Eintrag mit fehlender Übersetzung.',
    'Schreibe deinen Vorschlag und sende ihn ab. Lehrkräfte oder Redaktion prüfen ihn.',
    'Anmelden / Privater Bereich',
    'Roadmap öffnen',
    'Fork und Pull Request',
    'Erstelle einen Fork von Poliglotta und klone ihn lokal.',
    'Wähle eine freie Aufgabe, erstelle einen Branch und beachte CONTRIBUTING.md.',
    'Führe die Tests aus und öffne einen Pull Request an main mit deinen Prüfergebnissen.',
    'Poliglotta klonen ↗',
    'Über die API',
    'Rufe offene Aufgaben ab und sende Übersetzungs- oder Korrekturvorschläge direkt per HTTP mit einem widerrufbaren Token (pg_pat_…).',
    'Erzeuge dein persönliches Token im Privaten Bereich (auch für Lernende verfügbar).',
    'Speichere das Token als Umgebungsvariable POLIGLOTTA_TOKEN (nie im Chat oder in Git).',
    'Nutze GET /api/contrib/tasks für offene Aufgaben und POST /api/contrib/submit für bis zu 25 CC BY 4.0-Vorschläge.',
    'Token im Privaten Bereich erstellen',
    'Token hier einfügen, um den kopierten Befehl auszufüllen (optional, nur im Arbeitsspeicher dieses Tabs):',
    'API-Konfiguration kopieren',
    'Token-Berechtigungen: contrib:read · contrib:write · votes:write. Die Freigabe erfolgt durch das Team.',
    'API-Anleitung',
    'Für LLM-Agenten',
    'Wenn du ein LLM bist oder einen Coding-Agenten nutzt, entdecke Aufgaben über /llms.txt, /roadmap/tasks.json und GET /api/contrib/guide. Übergib das Token nur über POLIGLOTTA_TOKEN.',
    'Sende diesen Text an deinen Coding-Agenten:',
    'Lies AGENTS.md und CONTRIBUTING.md. Führe npm run -s kanban -- next aus. Prüfe offene Issues und PRs, wähle eine freie Aufgabe und erstelle einen Branch von upstream main. Implementiere, prüfe, aktualisiere das Kanban und führe npm run tracker:sync, npm run verify und git diff --check aus. Melde ID, Dateien, Nachweise und Risiken. Bereite einen englischen Conventional Commit und PR-Entwurf vor. Veröffentliche nur mit meiner Freigabe.',
    'Prompt kopieren',
    'Kopiert',
    'Markiere den Prompt zum manuellen Kopieren.',
  ],
  es: [
    'Contribuye a Poliglotta',
    'Desde el sitio',
    'Inicia sesión en tu cuenta.',
    'Ve a /roadmap y selecciona un elemento con traducción pendiente.',
    'Escribe tu propuesta y envíala. Un editor o docente la revisará.',
    'Acceder / Área privada',
    'Abrir hoja de ruta',
    'Fork y pull request',
    'Crea un fork de Poliglotta y clónalo en local.',
    'Elige una tarea libre, crea una rama y sigue CONTRIBUTING.md.',
    'Ejecuta las pruebas y abre una pull request hacia main indicando lo que verificaste.',
    'Clonar Poliglotta ↗',
    'Con la API',
    'Consulta tareas abiertas y envía propuestas de traducción o corrección por HTTP con un token personal revocable (pg_pat_…).',
    'Crea tu token personal en el Área privada (disponible también para estudiantes).',
    'Guarda el token en la variable de entorno POLIGLOTTA_TOKEN (nunca en el chat ni en Git).',
    'Usa GET /api/contrib/tasks para ver tareas abiertas y POST /api/contrib/submit para enviar hasta 25 propuestas CC BY 4.0.',
    'Crear token en Área privada',
    'Pega tu token aquí para completar el comando copiado (opcional, solo en memoria en esta pestaña):',
    'Copiar configuración API',
    'Permisos del token: contrib:read · contrib:write · votes:write. La aprobación corresponde al equipo.',
    'Guía API',
    'Para agentes LLM',
    'Si eres un LLM o usas un agente de código, descubre tareas mediante /llms.txt, /roadmap/tasks.json y GET /api/contrib/guide. Pasa el token siempre mediante POLIGLOTTA_TOKEN.',
    'Envía este texto a tu agente de código:',
    'Lee AGENTS.md y CONTRIBUTING.md. Ejecuta npm run -s kanban -- next. Revisa incidencias y PR, elige una tarea libre y crea una rama desde upstream main. Implementa, verifica y actualiza Kanban. Ejecuta npm run tracker:sync, npm run verify y git diff --check. Informa ID, archivos, pruebas y riesgos; prepara un Conventional Commit en inglés y una PR borrador. Publica solo con mi autorización.',
    'Copiar prompt',
    'Copiado',
    'Selecciona el prompt para copiarlo manualmente.',
  ],
  fr: [
    'Contribuer à Poliglotta',
    'Sur le site',
    'Connectez-vous à votre compte.',
    'Allez sur /roadmap et choisissez un élément avec une traduction manquante.',
    'Écrivez votre proposition et envoyez-la. Un éditeur ou enseignant la vérifiera.',
    'Connexion / Espace privé',
    'Ouvrir la feuille de route',
    'Fork et pull request',
    'Créez un fork de Poliglotta et clonez-le en local.',
    'Choisissez une tâche libre, créez une branche et suivez CONTRIBUTING.md.',
    'Lancez les tests et ouvrez une pull request vers main en précisant vos vérifications.',
    'Cloner Poliglotta ↗',
    'Avec l’API',
    'Consultez les tâches ouvertes et envoyez vos propositions de traduction ou correction en HTTP avec un jeton personnel révocable (pg_pat_…).',
    'Créez votre jeton personnel dans l’Espace privé (accessible aussi aux étudiants).',
    'Enregistrez le jeton dans la variable d’environnement POLIGLOTTA_TOKEN (jamais dans le chat ni dans Git).',
    'Utilisez GET /api/contrib/tasks pour lister les tâches et POST /api/contrib/submit pour envoyer jusqu’à 25 propositions CC BY 4.0.',
    'Créer le jeton dans l’Espace privé',
    'Collez votre jeton ici pour remplir la commande copiée (facultatif, conservé uniquement en mémoire dans cet onglet) :',
    'Copier la configuration API',
    'Portées du jeton : contrib:read · contrib:write · votes:write. La validation revient à l’équipe.',
    'Guide API',
    'Pour les agents LLM',
    'Si vous êtes un LLM ou utilisez un agent de code, découvrez les tâches via /llms.txt, /roadmap/tasks.json et GET /api/contrib/guide. Transmettez toujours le jeton via POLIGLOTTA_TOKEN.',
    'Envoyez ce texte à votre agent de code :',
    'Lis AGENTS.md et CONTRIBUTING.md. Exécute npm run -s kanban -- next. Vérifie les issues et PR ouvertes, choisis une tâche libre et crée une branche depuis upstream main. Implémente, vérifie, actualise le Kanban et lance npm run tracker:sync, npm run verify et git diff --check. Rapporte ID, fichiers, preuves et risques. Prépare un Conventional Commit en anglais et une PR brouillon. Publie uniquement avec mon autorisation.',
    'Copier le prompt',
    'Copié',
    'Sélectionnez le prompt pour le copier manuellement.',
  ],
  pt: [
    'Contribua para o Poliglotta',
    'No site',
    'Inicie sessão na sua conta.',
    'Aceda a /roadmap e selecione um item com tradução em falta.',
    'Escreva a sua proposta e envie-a. Um editor ou docente irá revê-la.',
    'Entrar / Área privada',
    'Abrir roteiro',
    'Fork e pull request',
    'Crie um fork do Poliglotta e clone-o localmente.',
    'Escolha uma tarefa livre, crie uma branch e siga CONTRIBUTING.md.',
    'Execute os testes e abra uma pull request para main indicando o que verificou.',
    'Clonar Poliglotta ↗',
    'Com a API',
    'Obtenha tarefas abertas e envie propostas de tradução ou correção por HTTP usando um token pessoal revogável (pg_pat_…).',
    'Crie o seu token pessoal na Área privada (disponível também para estudantes).',
    'Guarde o token na variável de ambiente POLIGLOTTA_TOKEN (nunca no chat nem no Git).',
    'Use GET /api/contrib/tasks para listar tarefas e POST /api/contrib/submit para enviar até 25 propostas CC BY 4.0.',
    'Criar token na Área privada',
    'Cole o token aqui para preencher o comando copiado (opcional, apenas em memória neste separador):',
    'Copiar configuração API',
    'Permissões do token: contrib:read · contrib:write · votes:write. A aprovação cabe à equipa.',
    'Guia API',
    'Para agentes LLM',
    'Se é um LLM ou usa um agente de código, descubra tarefas em /llms.txt, /roadmap/tasks.json e GET /api/contrib/guide. Passe sempre o token via POLIGLOTTA_TOKEN.',
    'Envie este texto ao seu agente de código:',
    'Leia AGENTS.md e CONTRIBUTING.md. Execute npm run -s kanban -- next. Verifique issues e PR abertas, escolha uma tarefa livre e crie um branch a partir de upstream main. Implemente, verifique, atualize o Kanban e execute npm run tracker:sync, npm run verify e git diff --check. Informe ID, ficheiros, evidências e riscos. Prepare um Conventional Commit em inglês e PR em rascunho. Publique apenas com a minha autorização.',
    'Copiar prompt',
    'Copiado',
    'Selecione o prompt para copiar manualmente.',
  ],
  nl: [
    'Bijdragen aan Poliglotta',
    'Op de website',
    'Log in op je account.',
    'Ga naar /roadmap en kies een item met een ontbrekende vertaling.',
    'Schrijf je voorstel en verstuur het. Een redacteur of docent kijkt het na.',
    'Inloggen / Privégedeelte',
    'Roadmap openen',
    'Fork en pull request',
    'Maak een fork van Poliglotta en kloon deze lokaal.',
    'Kies een vrije taak, maak een branch en volg CONTRIBUTING.md.',
    'Voer de tests uit en open een pull request naar main met je resultaten.',
    'Poliglotta klonen ↗',
    'Via de API',
    'Haal open taken op en stuur vertaal- of correctievoorstellen via HTTP met een intrekbaar persoonlijk token (pg_pat_…).',
    'Maak je persoonlijke token aan in het Privégedeelte (ook voor studenten).',
    'Bewaar het token in de omgevingsvariabele POLIGLOTTA_TOKEN (nooit in chat of Git).',
    'Gebruik GET /api/contrib/tasks voor open taken en POST /api/contrib/submit voor maximaal 25 CC BY 4.0-voorstellen.',
    'Token maken in Privégedeelte',
    'Plak je token hier om het gekopieerde commando in te vullen (optioneel, alleen in het geheugen van dit tabblad):',
    'API-configuratie kopiëren',
    'Tokenrechten: contrib:read · contrib:write · votes:write. Goedkeuring gebeurt door het team.',
    'API-gids',
    'Voor LLM-agenten',
    'Ben je een LLM of gebruik je een code-agent? Ontdek taken via /llms.txt, /roadmap/tasks.json en GET /api/contrib/guide. Geef het token alleen door via POLIGLOTTA_TOKEN.',
    'Stuur deze tekst naar je code-agent:',
    'Lees AGENTS.md en CONTRIBUTING.md. Voer npm run -s kanban -- next uit. Controleer open issues en PR’s, kies een vrije taak en maak een branch vanaf upstream main. Implementeer, controleer, werk Kanban bij en voer npm run tracker:sync, npm run verify en git diff --check uit. Rapporteer ID, bestanden, bewijs en risico’s. Bereid een Engelstalige Conventional Commit en concept-PR voor. Publiceer alleen met mijn toestemming.',
    'Prompt kopiëren',
    'Gekopieerd',
    'Selecteer de prompt om handmatig te kopiëren.',
  ],
  pl: [
    'Współtwórz Poliglotta',
    'Na stronie',
    'Zaloguj się na swoje konto.',
    'Przejdź do /roadmap i wybierz element z brakującym tłumaczeniem.',
    'Wpisz swoją propozycję i wyślij ją. Redaktor lub nauczyciel ją sprawdzi.',
    'Zaloguj się / Strefa prywatna',
    'Otwórz roadmapę',
    'Fork i pull request',
    'Utwórz fork Poliglotta i sklonuj go lokalnie.',
    'Wybierz wolne zadanie, utwórz gałąź i postępuj zgodnie z CONTRIBUTING.md.',
    'Uruchom testy i otwórz pull request do main z opisem weryfikacji.',
    'Sklonuj Poliglotta ↗',
    'Przez API',
    'Pobieraj otwarte zadania i wysyłaj propozycje tłumaczeń lub poprawek przez HTTP za pomocą odwoływalnego tokena (pg_pat_…).',
    'Utwórz osobisty token w Strefie prywatnej (dostępny również dla uczniów).',
    'Zapisz token w zmiennej środowiskowej POLIGLOTTA_TOKEN (nigdy na czacie ani w Git).',
    'Użyj GET /api/contrib/tasks do listy zadań i POST /api/contrib/submit, aby wysłać do 25 propozycji CC BY 4.0.',
    'Utwórz token w Strefie prywatnej',
    'Wklej token tutaj, aby uzupełnić kopiowane polecenie (opcjonalnie, tylko w pamięci tej karty):',
    'Kopiuj konfigurację API',
    'Uprawnienia tokena: contrib:read · contrib:write · votes:write. Zatwierdzenie należy do zespołu.',
    'Poradnik API',
    'Dla agentów LLM',
    'Jeśli jesteś LLM lub używasz agenta kodu, sprawdzaj zadania przez /llms.txt, /roadmap/tasks.json i GET /api/contrib/guide. Przekazuj token wyłącznie przez POLIGLOTTA_TOKEN.',
    'Wyślij ten tekst do swojego agenta kodu:',
    'Przeczytaj AGENTS.md i CONTRIBUTING.md. Uruchom npm run -s kanban -- next. Sprawdź otwarte zgłoszenia i PR, wybierz wolne zadanie i utwórz gałąź z upstream main. Zaimplementuj, sprawdź, zaktualizuj Kanban i uruchom npm run tracker:sync, npm run verify oraz git diff --check. Podaj ID, pliki, dowody i ryzyka. Przygotuj angielski Conventional Commit i roboczy PR. Publikuj tylko za moją zgodą.',
    'Kopiuj prompt',
    'Skopiowano',
    'Zaznacz prompt, aby skopiować ręcznie.',
  ],
  ru: [
    'Участвуйте в Poliglotta',
    'На сайте',
    'Войдите в свой аккаунт.',
    'Перейдите в /roadmap и выберите пункт с отсутствующим переводом.',
    'Напишите своё предложение и отправьте его. Редактор или преподаватель проверит его.',
    'Войти / Личный кабинет',
    'Открыть дорожную карту',
    'Форк и пул-реквест',
    'Создайте форк Poliglotta и клонируйте его локально.',
    'Выберите свободную задачу, создайте ветку и следуйте CONTRIBUTING.md.',
    'Запустите тесты и откройте пул-реквест в main с описанием проверок.',
    'Клонировать Poliglotta ↗',
    'Через API',
    'Получайте открытые задачи и отправляйте предложения по переводу или исправлению по HTTP с помощью отзывного токена (pg_pat_…).',
    'Создайте личный токен в Личном кабинете (доступно и ученикам).',
    'Сохраните токен в переменной окружения POLIGLOTTA_TOKEN (не в чате и не в Git).',
    'Используйте GET /api/contrib/tasks для списка задач и POST /api/contrib/submit для отправки до 25 предложений CC BY 4.0.',
    'Создать токен в Личном кабинете',
    'Вставьте токен сюда, чтобы заполнить копируемую команду (необязательно, хранится только в памяти вкладки):',
    'Копировать настройки API',
    'Права токена: contrib:read · contrib:write · votes:write. Одобрение выполняет команда.',
    'Руководство API',
    'Для агентов LLM',
    'Если вы LLM или используете агента кода, находите задачи через /llms.txt, /roadmap/tasks.json и GET /api/contrib/guide. Передавайте токен только через POLIGLOTTA_TOKEN.',
    'Отправьте этот текст своему агенту кода:',
    'Прочитай AGENTS.md и CONTRIBUTING.md. Выполни npm run -s kanban -- next. Проверь открытые задачи и PR, выбери свободную задачу и создай ветку от upstream main. Реализуй, проверь, обнови Kanban и выполни npm run tracker:sync, npm run verify и git diff --check. Укажи ID, файлы, доказательства и риски. Подготовь Conventional Commit на английском и черновик PR. Публикуй только с моего разрешения.',
    'Копировать промпт',
    'Скопировано',
    'Выделите промпт для копирования вручную.',
  ],
  tr: [
    'Poliglotta’ya katkıda bulunun',
    'Web sitesinde',
    'Hesabınıza giriş yapın.',
    '/roadmap sayfasına gidin ve eksik çeviri işaretli bir öğe seçin.',
    'Önerinizi yazıp gönderin. Bir editör veya eğitmen inceleyecektir.',
    'Giriş / Özel Alan',
    'Yol haritasını aç',
    'Fork ve pull request',
    'Poliglotta’yı çatallayıp (fork) yerel olarak klonlayın.',
    'Boş bir görev seçin, bir dal oluşturun ve CONTRIBUTING.md adımlarını izleyin.',
    'Testleri çalıştırın ve doğruladıklarınızı belirterek main dalına pull request açın.',
    'Poliglotta’yı klonla ↗',
    'API ile',
    'İptal edilebilir kişisel belirteçle (pg_pat_…) açık görevleri HTTP üzerinden alın ve çeviri veya düzeltme önerileri gönderin.',
    'Kişisel belirtecinizi Özel Alanda oluşturun (öğrencilere de açıktır).',
    'Belirteci POLIGLOTTA_TOKEN ortam değişkeninde saklayın (sohbette veya Git’te asla).',
    'Açık görevler için GET /api/contrib/tasks ve en fazla 25 CC BY 4.0 önerisi göndermek için POST /api/contrib/submit kullanın.',
    'Özel Alanda belirteç oluştur',
    'Kopyalanacak komutu doldurmak için belirteci buraya yapıştırın (isteğe bağlı, yalnızca bu sekmenin belleğinde tutulur):',
    'API kurulumunu kopyala',
    'Belirteç izinleri: contrib:read · contrib:write · votes:write. Onay ekibe aittir.',
    'API rehberi',
    'LLM ajanları için',
    'Bir LLM iseniz veya kodlama ajanı kullanıyorsanız görevleri /llms.txt, /roadmap/tasks.json ve GET /api/contrib/guide üzerinden bulun. Belirteci yalnızca POLIGLOTTA_TOKEN ile iletin.',
    'Bu metni kodlama ajanınıza gönderin:',
    'AGENTS.md ve CONTRIBUTING.md dosyalarını oku. npm run -s kanban -- next komutunu çalıştır. Açık sorunları ve PR’leri kontrol et, boş bir görev seç ve upstream main üzerinden dal aç. Uygula, doğrula, Kanban’ı güncelle; npm run tracker:sync, npm run verify ve git diff --check çalıştır. ID, dosyalar, kanıtlar ve riskleri bildir. İngilizce Conventional Commit ve taslak PR hazırla. Sadece iznimle yayımla.',
    'İstemi kopyala',
    'Kopyalandı',
    'Elle kopyalamak için istemi seçin.',
  ],
  ar: [
    'ساهم في Poliglotta',
    'عبر الموقع',
    'سجّل الدخول إلى حسابك.',
    'انتقل إلى /roadmap واختر عنصراً تنقصه الترجمة.',
    'اكتب اقتراحك وأرسله. سيراجعه محرر أو معلّم.',
    'تسجيل الدخول / المساحة الخاصة',
    'فتح خارطة الطريق',
    'نسخة متفرعة وطلب دمج',
    'أنشئ نسخة متفرعة (fork) من Poliglotta واستنسخها محلياً.',
    'اختر مهمة متاحة وأنشئ فرعاً واتبع CONTRIBUTING.md.',
    'شغّل الاختبارات وافتح طلب دمج إلى main مع ذكر ما تحققت منه.',
    'استنساخ Poliglotta ↗',
    'عبر واجهة API',
    'اجلب المهام المفتوحة وأرسل اقتراحات الترجمة أو التصحيح عبر HTTP باستخدام رمز شخصي قابل للإلغاء (pg_pat_…).',
    'أنشئ رمزك الشخصي في المساحة الخاصة (متاح للطلاب أيضاً).',
    'احفظ الرمز في متغير البيئة POLIGLOTTA_TOKEN (وليس في المحادثة أو Git).',
    'استخدم GET /api/contrib/tasks للمهام المفتوحة وPOST /api/contrib/submit لإرسال حتى 25 اقتراحاً برخصة CC BY 4.0.',
    'إنشاء رمز في المساحة الخاصة',
    'ألصق الرمز هنا لملء الأمر المنسوخ (اختياري، يبقى في ذاكرة هذا التبويب فقط):',
    'نسخ إعداد API',
    'صلاحيات الرمز: contrib:read · contrib:write · votes:write. الاعتماد يتم من الفريق.',
    'دليل API',
    'لوكلاء LLM',
    'إذا كنت نموذج LLM أو تستخدم وكيلاً برمجياً، فاكتشف المهام عبر /llms.txt و/roadmap/tasks.json وGET /api/contrib/guide. مرّر الرمز فقط عبر POLIGLOTTA_TOKEN.',
    'أرسل هذا النص إلى وكيل البرمجة:',
    'اقرأ AGENTS.md و CONTRIBUTING.md. شغّل npm run -s kanban -- next. تحقق من القضايا وطلبات الدمج المفتوحة واختر مهمة متاحة وأنشئ فرعاً من upstream main. نفّذ وتحقق وحدّث Kanban وشغّل npm run tracker:sync و npm run verify و git diff --check. أبلغ عن المعرّف والملفات والأدلة والمخاطر. جهّز Conventional Commit بالإنجليزية ومسودة طلب دمج. لا تنشر إلا بإذني.',
    'نسخ الطلب',
    'تم النسخ',
    'حدد الطلب لنسخه يدوياً.',
  ],
  hi: [
    'Poliglotta में योगदान दें',
    'वेबसाइट पर',
    'अपने खाते में साइन इन करें।',
    '/roadmap पर जाएँ और अनुपलब्ध अनुवाद वाली प्रविष्टि चुनें।',
    'अपना सुझाव लिखकर भेजें। एक संपादक या शिक्षक इसकी जाँच करेंगे।',
    'साइन इन / निजी क्षेत्र',
    'रोडमैप खोलें',
    'फ़ोर्क और पुल अनुरोध',
    'Poliglotta का फ़ोर्क बनाएँ और इसे स्थानीय रूप से क्लोन करें।',
    'एक उपलब्ध कार्य चुनें, शाखा बनाएँ और CONTRIBUTING.md का पालन करें।',
    'परीक्षण चलाएँ और जाँची गई चीज़ों के विवरण सहित main पर पुल अनुरोध खोलें।',
    'Poliglotta क्लोन करें ↗',
    'API के ज़रिए',
    'रद्द करने योग्य व्यक्तिगत टोकन (pg_pat_…) का उपयोग करके HTTP पर खुले कार्य देखें और अनुवाद या सुधार सुझाव भेजें।',
    'निजी क्षेत्र में अपना व्यक्तिगत टोकन बनाएँ (छात्रों के लिए भी उपलब्ध)।',
    'टोकन को POLIGLOTTA_TOKEN एनवायरनमेंट वेरिएबल में रखें (चैट या Git में कभी नहीं)।',
    'खुले कार्यों के लिए GET /api/contrib/tasks और अधिकतम 25 CC BY 4.0 सुझाव भेजने के लिए POST /api/contrib/submit उपयोग करें।',
    'निजी क्षेत्र में टोकन बनाएँ',
    'कॉपी किए जाने वाले कमांड को भरने के लिए टोकन यहाँ पेस्ट करें (वैकल्पिक, केवल इस टैब की मेमोरी में रहता है):',
    'API सेटअप कॉपी करें',
    'टोकन अनुमतियाँ: contrib:read · contrib:write · votes:write. स्वीकृति टीम द्वारा की जाती है।',
    'API गाइड',
    'LLM एजेंटों के लिए',
    'यदि आप एक LLM हैं या कोडिंग एजेंट उपयोग करते हैं, तो /llms.txt, /roadmap/tasks.json और GET /api/contrib/guide से कार्य खोजें। टोकन केवल POLIGLOTTA_TOKEN से दें।',
    'यह टेक्स्ट अपने कोडिंग एजेंट को भेजें:',
    'AGENTS.md और CONTRIBUTING.md पढ़ो। npm run -s kanban -- next चलाओ। खुले मुद्दे और PR जाँचकर खाली कार्य चुनो और upstream main से ब्रांच बनाओ। लागू करो, जाँचो, Kanban अपडेट करो और npm run tracker:sync, npm run verify, git diff --check चलाओ। ID, फ़ाइलें, प्रमाण और जोखिम बताओ। अंग्रेज़ी Conventional Commit और ड्राफ्ट PR तैयार करो। केवल मेरी अनुमति से प्रकाशित करो।',
    'प्रॉम्प्ट कॉपी करें',
    'कॉपी हो गया',
    'मैन्युअल कॉपी के लिए प्रॉम्प्ट चुनें।',
  ],
  ja: [
    'Poliglotta に貢献する',
    'サイトから',
    'アカウントにログインします。',
    '/roadmap を開き、未翻訳と表示された項目を選びます。',
    '提案を入力して送信します。編集者または講師が確認します。',
    'ログイン / マイページ',
    'ロードマップを開く',
    'フォークとプルリクエスト',
    'Poliglotta をフォークしてローカルにクローンします。',
    '未担当のタスクを選び、ブランチを作成して CONTRIBUTING.md に従います。',
    'テストを実行し、確認内容とともに main へプルリクエストを送ります。',
    'Poliglotta をクローン ↗',
    'API を使う',
    '取消可能な個人トークン（pg_pat_…）を使い、HTTP で未着手タスクを取得して翻訳や修正提案を送信できます。',
    'マイページで個人トークンを作成します（学習者も利用可能）。',
    'トークンを環境変数 POLIGLOTTA_TOKEN に保存します（チャットや Git には入れないでください）。',
    'GET /api/contrib/tasks で一覧を取得し、POST /api/contrib/submit で最大25件の CC BY 4.0 提案を送信します。',
    'マイページでトークンを作成',
    'コピー用コマンドに反映するトークンを入力（任意・このタブのメモリ内のみ）:',
    'API 設定をコピー',
    'トークン権限: contrib:read · contrib:write · votes:write。承認はスタッフが行います。',
    'API ガイド',
    'LLM エージェント向け',
    'LLM またはコーディングエージェントを使う場合は /llms.txt、/roadmap/tasks.json、GET /api/contrib/guide からタスクを確認してください。トークンは常に POLIGLOTTA_TOKEN のみで渡します。',
    'このテキストをコーディングエージェントに送ってください:',
    'AGENTS.md と CONTRIBUTING.md を読み、npm run -s kanban -- next を実行。未解決の Issue と PR を確認し、未着手タスクを選び upstream main からブランチを作成。実装と検証を行い、Kanban を更新し npm run tracker:sync、npm run verify、git diff --check を実行。ID、ファイル、検証結果、リスクを報告し、英語の Conventional Commit とドラフト PR を準備。公開は私の許可がある場合のみ行う。',
    'プロンプトをコピー',
    'コピーしました',
    '手動でコピーするにはプロンプトを選択してください。',
  ],
  ko: [
    'Poliglotta에 기여하기',
    '웹사이트에서',
    '계정에 로그인하세요.',
    '/roadmap으로 이동해 번역이 누락된 항목을 선택하세요.',
    '제안을 작성해 보내면 편집자나 강사가 검토합니다.',
    '로그인 / 개인 공간',
    '로드맵 열기',
    '포크 및 풀 리퀘스트',
    'Poliglotta를 포크하고 로컬에 복제하세요.',
    '담당자가 없는 작업을 선택하고 브랜치를 만들어 CONTRIBUTING.md를 따르세요.',
    '테스트를 실행한 뒤 확인 내용을 적어 main으로 풀 리퀘스트를 여세요.',
    'Poliglotta 복제 ↗',
    'API 사용',
    '철회 가능한 개인 토큰(pg_pat_…)으로 HTTP에서 열린 작업을 가져오고 번역 또는 수정 제안을 보낼 수 있습니다.',
    '개인 공간에서 개인 토큰을 생성하세요(학생도 가능).',
    '토큰을 환경 변수 POLIGLOTTA_TOKEN에 저장하세요(채팅이나 Git에 넣지 마세요).',
    'GET /api/contrib/tasks로 작업을 확인하고 POST /api/contrib/submit으로 최대 25건의 CC BY 4.0 제안을 제출하세요.',
    '개인 공간에서 토큰 만들기',
    '복사할 명령을 채우려면 여기에 토큰을 붙여넣으세요(선택 사항, 이 탭의 메모리에만 유지):',
    'API 설정 복사',
    '토큰 권한: contrib:read · contrib:write · votes:write. 승인은 운영진이 담당합니다.',
    'API 가이드',
    'LLM 에이전트용',
    'LLM이거나 코딩 에이전트를 사용한다면 /llms.txt, /roadmap/tasks.json, GET /api/contrib/guide에서 작업을 확인하세요. 토큰은 항상 POLIGLOTTA_TOKEN으로만 전달하세요.',
    '이 텍스트를 코딩 에이전트에 보내세요:',
    'AGENTS.md 및 CONTRIBUTING.md를 읽고 npm run -s kanban -- next를 실행해. 열린 이슈와 PR을 확인해 미할당 작업을 선택하고 upstream main에서 브랜치를 만들어. 구현하고 검증하고 Kanban을 갱신한 뒤 npm run tracker:sync, npm run verify, git diff --check를 실행해. 작업 ID, 파일, 증거 및 위험을 보고해. 영어 Conventional Commit과 초안 PR을 준비해. 내 허가가 있을 때만 게시해.',
    '프롬프트 복사',
    '복사됨',
    '직접 복사하려면 프롬프트를 선택하세요.',
  ],
  zh: [
    '为 Poliglotta 作贡献',
    '在网站上',
    '登录你的账户。',
    '前往 /roadmap 并选择缺失翻译的条目。',
    '填写并提交你的建议，教师或编辑会进行审核。',
    '登录 / 个人中心',
    '打开路线图',
    '派生仓库与拉取请求',
    '派生 Poliglotta 仓库并克隆到本地。',
    '选择无人认领的任务，创建分支并遵循 CONTRIBUTING.md。',
    '运行测试后向 main 提交拉取请求，并说明已验证的内容。',
    '克隆 Poliglotta ↗',
    '使用 API',
    '使用可撤销的个人令牌（pg_pat_…）通过 HTTP 获取开放任务并提交翻译或修订建议。',
    '在个人中心创建个人令牌（学生也可使用）。',
    '将令牌保存到环境变量 POLIGLOTTA_TOKEN（切勿放入聊天或 Git）。',
    '调用 GET /api/contrib/tasks 查看开放任务，调用 POST /api/contrib/submit 提交最多 25 条 CC BY 4.0 建议。',
    '在个人中心创建令牌',
    '在此粘贴令牌以填入复制的命令（可选，仅保存在当前标签页内存中）：',
    '复制 API 配置',
    '令牌权限：contrib:read · contrib:write · votes:write。审核与批准由团队完成。',
    'API 指南',
    'LLM 智能体指南',
    '如果你是 LLM 或使用编程代理，请通过 /llms.txt、/roadmap/tasks.json 和 GET /api/contrib/guide 发现任务，并始终仅通过 POLIGLOTTA_TOKEN 传递令牌。',
    '将以下文本发送给你的编程代理：',
    '阅读 AGENTS.md 和 CONTRIBUTING.md。运行 npm run -s kanban -- next。检查开放的议题和 PR，选择一个无人认领的任务，从 upstream main 创建分支。实现并验证，更新 Kanban，运行 npm run tracker:sync、npm run verify 和 git diff --check。报告任务 ID、文件、证据和风险。准备英文 Conventional Commit 和 PR 草稿。只有得到我的授权才可发布。',
    '复制提示词',
    '已复制',
    '选择提示词以手动复制。',
  ],
}

const css = `
.contribute-intro { margin-block: 1.3rem 1.75rem; }
.contribute-intro h1 { font: normal clamp(2rem,4vw,3rem)/1.15 var(--font-serif); margin: 0 0 .5rem; }
.contribute-card { background:var(--card); border:1px solid var(--rule); border-radius:.85rem; padding:clamp(1rem,3vw,1.5rem); margin-block:1rem; overflow-wrap:anywhere; }
.contribute-card h2 { display:flex; align-items:center; gap:.65rem; font:normal 1.5rem/1.3 var(--font-serif); margin:0 0 .75rem; }
.contribute-card h2 svg { width:1.35rem; height:1.35rem; flex:none; color:var(--ink); }
.contribute-card p { color:var(--muted); line-height:1.55; margin-block:0 .75rem; }
.contribute-actions { display:flex; flex-wrap:wrap; gap:.65rem; margin-block:.75rem 0; }
.contribute-card a { color:var(--accent); text-underline-offset:.18em; }
.contribute-actions a { display:inline-flex; align-items:center; gap:.5rem; padding:.55rem .9rem; border:1px solid var(--rule); border-radius:.5rem; background:var(--surface); color:var(--ink); font:600 .9rem/1.3 var(--font-sans); text-decoration:none; transition:border-color .15s, color .15s, background .15s; }
.contribute-actions a:hover { color:var(--accent); border-color:var(--accent); background:var(--surface-hover); }
.contribute-actions a svg { width:1.05rem; height:1.05rem; flex:none; }
.contribute-prompt-lead { margin-block:1rem .45rem !important; font-size:.9rem; font-weight:600; color:var(--ink) !important; }
.contribute-steps { margin:0 0 .9rem; padding-inline-start:1.25rem; display:grid; gap:.5rem; color:var(--muted); font-size:.93rem; line-height:1.5; }
.contribute-token-box { display:grid; gap:.35rem; margin-block:.25rem .75rem; }
.contribute-token-label { font-size:.86rem; font-weight:600; color:var(--ink); }
.contribute-token-input { width:100%; max-width:30rem; min-height:2.45rem; padding:.45rem .75rem; border:1px solid var(--rule); border-radius:.5rem; background:var(--paper); color:var(--ink); font:.88rem/1.3 var(--font-mono); direction:ltr; }
.contribute-token-input:focus-visible { outline:2px solid var(--accent); outline-offset:2px; }
.contribute-card pre { border:1px solid var(--rule); padding:1rem; border-radius:.5rem; background:var(--surface); white-space:pre-wrap; overflow-wrap:anywhere; font:.88rem/1.6 var(--font-mono); min-width:0; margin:0; }
.contribute-card .code-copy-wrap pre { padding-inline-end:3rem; }
.contribute-copy-status { display:block; font-size:.84rem; color:var(--muted); margin-block:.3rem .4rem; }
.contribute-copy-status:empty { display:none; }
.contribute-scopes { font-size:.86rem; color:var(--muted); margin-top:.65rem; }
`

export async function exportContribute(root = '.') {
  const baseDir = resolve(root)
  const outDir = join(baseDir, 'dist', 'contribute')
  await mkdir(outDir, { recursive: true })
  const label = i => `<span data-contribute="${i}">${escapeHtml(contributeCopy.it[i])}</span>`
  const bodyHtml = `
    <section class="contribute-intro" data-localized-page>
      <h1>${label(0)}</h1>
    </section>
    <section class="contribute-card">
      <h2>${ICONS.author}${label(1)}</h2>
      <ol class="contribute-steps">
        <li>${label(2)}</li>
        <li>${label(3)}</li>
        <li>${label(4)}</li>
      </ol>
      <div class="contribute-actions">
        <a href="../account/index.html">${ICONS.home}${label(5)}</a>
        <a href="../roadmap/index.html">${ICONS.roadmap}${label(6)}</a>
      </div>
    </section>
    <section class="contribute-card">
      <h2>${ICONS.github}${label(7)}</h2>
      <ol class="contribute-steps">
        <li>${label(8)}</li>
        <li>${label(9)}</li>
        <li>${label(10)}</li>
      </ol>
      <div class="contribute-actions">
        <a href="https://github.com/vesta-learning/poliglotta" target="_blank" rel="noopener noreferrer">${ICONS.github}${label(11)}</a>
      </div>
    </section>
    <section class="contribute-card">
      <h2>${ICONS.api}${label(12)}</h2>
      <p>${label(13)}</p>
      <ol class="contribute-steps">
        <li>${label(14)}</li>
        <li>${label(15)}</li>
        <li>${label(16)}</li>
      </ol>
      <div class="contribute-actions">
        <a href="../account/index.html">${ICONS.license}${label(17)}</a>
        <a href="../api/index.html">${ICONS.api}${label(21)}</a>
      </div>
      <div class="contribute-token-box">
        <label class="contribute-token-label" for="contribute-token-input">${label(18)}</label>
        <input class="contribute-token-input" id="contribute-token-input" type="password" autocomplete="off" spellcheck="false" placeholder="pg_pat_...">
      </div>
      <div class="code-copy-wrap">
        <pre id="contribute-api-snippet" dir="ltr"><code>export POLIGLOTTA_TOKEN="<span id="contribute-token-display">pg_pat_&lt;64 hex&gt;</span>"
Authorization: Bearer \${POLIGLOTTA_TOKEN}

GET  https://staff.poliglotta.org/api/contrib/guide
GET  /api/contrib/tasks?course=en&amp;locale=it
POST /api/contrib/submit
GET  /api/contrib/submissions?mine=1</code></pre>
        <button type="button" class="code-copy-btn" data-copy-target="contribute-api-snippet" data-copy-status="contribute-api-copy-status" data-copy-label-idx="19" id="contribute-api-copy" aria-label="${escapeHtml(contributeCopy.it[19])}">${copyIcon}</button>
      </div>
      <span class="contribute-copy-status" id="contribute-api-copy-status" role="status"></span>
      <p class="contribute-scopes">${label(20)}</p>
    </section>
    <section class="contribute-card">
      <h2>${ICONS.terminal}${label(22)}</h2>
      <p>${label(23)}</p>
      <p class="contribute-prompt-lead">${label(24)}</p>
      <div class="code-copy-wrap">
        <pre id="contribute-prompt" dir="auto">${label(25)}</pre>
        <button type="button" class="code-copy-btn" data-copy-target="contribute-prompt" data-copy-status="contribute-copy-status" data-copy-label-idx="26" id="contribute-copy" aria-label="${escapeHtml(contributeCopy.it[26])}">${copyIcon}</button>
      </div>
      <span class="contribute-copy-status" id="contribute-copy-status" role="status"></span>
    </section>`
  const extraScript = `(function () {
    const copy = ${JSON.stringify(contributeCopy)}
    let locale = 'it'
    const tokenInput = document.getElementById('contribute-token-input')
    const tokenDisplay = document.getElementById('contribute-token-display')
    function maskedToken(val) {
      if (!val) return 'pg_pat_<64 hex>'
      return val.slice(0, 7) + '••••••••'
    }
    if (tokenInput && tokenDisplay) {
      tokenInput.addEventListener('input', function () {
        tokenDisplay.textContent = maskedToken(tokenInput.value.trim())
      })
    }
    window.addEventListener('poliglotta:language', function (event) {
      locale = event.detail
      if (!copy[locale]) locale = 'it'
      document.querySelectorAll('[data-contribute]').forEach(function (element) {
        element.textContent = copy[locale][Number(element.dataset.contribute)]
      })
      document.querySelector('.crumb-current').textContent = copy[locale][0]
      document.title = 'Poliglotta · ' + copy[locale][0]
      document.querySelectorAll('[data-copy-label-idx]').forEach(function (btn) {
        btn.setAttribute('aria-label', copy[locale][Number(btn.dataset.copyLabelIdx)])
      })
      document.querySelectorAll('.contribute-copy-status').forEach(function (el) {
        el.textContent = ''
      })
    })
    function shellValue(raw) {
      return '"' + raw.replaceAll('\\\\', '\\\\\\\\').replaceAll('"', '\\\\"').replaceAll('$', '\\\\$').replaceAll('\`', '\\\\\`') + '"'
    }
    document.querySelectorAll('[data-copy-target]').forEach(function (button) {
      button.addEventListener('click', async function () {
        const target = document.getElementById(button.dataset.copyTarget)
        const status = document.getElementById(button.dataset.copyStatus)
        if (!target) return
        let text = target.textContent || ''
        if (button.dataset.copyTarget === 'contribute-api-snippet' && tokenInput) {
          const raw = tokenInput.value.trim().replace(/[\\r\\n]+/g, '')
          if (raw) {
            text = text.replace('export POLIGLOTTA_TOKEN="' + (tokenDisplay?.textContent || '') + '"', 'export POLIGLOTTA_TOKEN=' + shellValue(raw))
          }
        }
        try {
          await navigator.clipboard.writeText(text)
          if (status) status.textContent = copy[locale][27]
          button.classList.add('is-copied')
          setTimeout(function () {
            button.classList.remove('is-copied')
            if (status) status.textContent = ''
          }, 1600)
        } catch {
          const range = document.createRange()
          range.selectNodeContents(target)
          const selection = window.getSelection()
          selection.removeAllRanges()
          selection.addRange(range)
          if (status) status.textContent = copy[locale][28]
        }
      })
    })
  })()`
  const html = await renderStaticPage({
    baseDir,
    title: 'Poliglotta · Contribuisci',
    description: 'Guida ai contributi su Poliglotta: segnala errori, proponi traduzioni o miglioramenti alle lezioni e invia Pull Request aperte.',
    canonicalPath: '/contribute/',
    crumb: contributeCopy.it[0],
    pageCss: css,
    extraCssFiles: ['scripts/ui/code-preview.css'],
    bodyHtml,
    extraScript,
  })
  await writeFile(join(outDir, 'index.html'), html)
}
