import { LOGO_SVG } from '../ui/brand.mjs'
import { copyIcon } from '../ui/code-preview.mjs'
import { mkdir, writeFile } from 'node:fs/promises'
import { join, resolve } from 'node:path'
import { escapeHtml, ICONS } from '../ui/html.mjs'
import { renderStaticPage } from '../ui/page-shell.mjs'

export const contributeCopy = {
  it: [
    "Contribuisci a Poliglotta",
    "Dal sito",
    "Accedi dalla home. Nei download e nella roadmap seleziona “Traduzione mancante”, scrivi la tua proposta e indica se hai usato un’IA. Un docente o un editor la controllerà.",
    "Con un fork e una pull request",
    "Crea un fork di Poliglotta e clonalo. Scegli un’attività libera, apri un branch e segui CONTRIBUTING.md. Dopo i test, apri una pull request verso main indicando cosa hai verificato.",
    "Con le API o un agente LLM",
    "Anche da studente puoi generare un token revocabile dal profilo, in “Connetti il tuo LLM”. Salvalo come POLIGLOTTA_TOKEN nell’ambiente dell’agente. Non inserirlo nel prompt o nel repository.",
    "Leggi AGENTS.md e CONTRIBUTING.md. Esegui npm run -s kanban -- next e verifica che nessuna PR copra il task. Lavora su un branch, aggiorna il Kanban ed esegui npm run tracker:sync, npm run verify e git diff --check. Prepara una PR con ID e risultati. Chiedimi conferma prima di pubblicare.",
    "Copia prompt",
    "Copiato",
    "Seleziona il prompt per copiarlo manualmente.",
    "Pagina iniziale",
    "Guida API",
    "Leggi le attività, prepara fino a 25 proposte per invio e dichiara fonte, licenza e strumento usato. Il token permette di proporre e votare. L’approvazione spetta allo staff.",
    "Clona Poliglotta ↗",
    "Invia questo testo al tuo agente di codice:",
    "Crea il tuo token personale (pg_pat_…) nel profilo: apri la pagina iniziale, accedi e seleziona “Connetti il tuo LLM (Codex / AI)”.",
    "Salva il token nella variabile d’ambiente POLIGLOTTA_TOKEN (mai in chat o in Git). In Authorization: Bearer ${POLIGLOTTA_TOKEN}, la sintassi ${...} legge automaticamente quella variabile.",
    "Inserisci qui il token per compilare il comando copiabile (facoltativo, resta solo in memoria in questa scheda):",
    "Copia configurazione API",
    "Permessi del token: contrib:read · contrib:write · votes:write.",
    "Apri la pagina iniziale per creare il token →",
  ],
  en: [
    "Contribute to Poliglotta",
    "On the website",
    "Sign in on the home page. Select a missing translation on Downloads or Roadmap, enter your suggestion and disclose any AI assistance. A teacher or editor will review it.",
    "Fork and open a pull request",
    "Fork and clone Poliglotta. Pick an unclaimed task, create a branch and follow CONTRIBUTING.md. Run tests and open a pull request to main with your results.",
    "API and LLM agents",
    "Students can generate a revocable token in the account panel under Connect your LLM. Set POLIGLOTTA_TOKEN in the agent environment. Keep it out of prompts and Git.",
    "Read AGENTS.md and CONTRIBUTING.md. Run npm run -s kanban -- next. Check open issues and PRs and select one unclaimed todo; branch from upstream main. Implement and verify, update the Kanban and regenerate the tracker with npm run tracker:sync. Run npm run verify and git diff --check. Report ID, files, evidence and risks; prepare an English Conventional Commit and draft PR. Publish only with my authorization.",
    "Copy prompt",
    "Copied",
    "Select the prompt to copy it manually.",
    "Home",
    "API guide",
    "Fetch tasks and submit up to 25 proposals at once with sources, license and tools used. The token allows suggestions and votes. Staff review submissions.",
    "Clone Poliglotta ↗",
    "Send this prompt to your coding agent:",
    "Create your personal token (pg_pat_…) in your profile: open the Home page, sign in, and select “Connect your LLM (Codex / AI)”.",
    "Store the token in the POLIGLOTTA_TOKEN environment variable (never in chat or Git). In Authorization: Bearer ${POLIGLOTTA_TOKEN}, ${...} reads that variable automatically.",
    "Paste your token here to fill the copied command (optional, kept only in memory in this tab):",
    "Copy API setup",
    "Token scopes: contrib:read · contrib:write · votes:write.",
    "Open Home to create your token →",
  ],
  de: [
    "Bei Poliglotta mitwirken",
    "Auf der Website",
    "Anmelden, in Downloads oder im Projektplan eine fehlende Übersetzung wählen und einen Vorschlag mit Angabe der KI-Hilfe einreichen. Lehrkräfte oder Redaktion prüfen ihn.",
    "Fork und Pull Request",
    "Poliglotta forken und klonen. Eine freie Aufgabe wählen, einen Branch erstellen und CONTRIBUTING.md beachten. Nach den Tests einen Pull Request an main senden.",
    "API und LLM-Agenten",
    "Melde dich an und öffne die LLM-Verbindung (Codex / AI). Erzeuge ein widerrufbares persönliches pg_pat_…-Token, auch für Lernende verfügbar. Übergib es über POLIGLOTTA_TOKEN in der Agentenumgebung. Nutze deinen KI-Tarif und die API-Anleitung für Aufgaben, Beiträge und Stimmen. Halte das Token geheim.",
    "Lies AGENTS.md und CONTRIBUTING.md. Führe npm run -s kanban -- next aus. Prüfe offene Issues und PRs, wähle eine freie Aufgabe und erstelle einen Branch von upstream main. Implementiere, prüfe, aktualisiere das Kanban und führe npm run tracker:sync, npm run verify und git diff --check aus. Melde ID, Dateien, Nachweise und Risiken. Bereite einen englischen Conventional Commit und PR-Entwurf vor. Veröffentliche nur mit meiner Freigabe.",
    "Prompt kopieren",
    "Kopiert",
    "Markiere den Prompt zum manuellen Kopieren.",
    "Startseite",
    "API-Anleitung",
    "Prüfe selbst Genauigkeit, Herkunft und CC BY 4.0- oder CC0 1.0-Lizenz. Vorschläge warten auf menschliche Prüfung; arbeite bei Korrekturen mit Prüfern zusammen. Eigene Beiträge dürfen nicht bewertet werden. Elo startet bei 1000 (400–2400) und passt das Stimmgewicht nach Entscheidungen an, ohne Freigabe oder Veröffentlichung zu garantieren.",
    "Poliglotta klonen ↗",
    "Sende diesen Text an deinen Coding-Agenten:",
    "Erzeuge dein persönliches Token (pg_pat_…) im Profil: Öffne die Startseite, melde dich an und wähle „Connect your LLM (Codex / AI)“.",
    "Speichere das Token als Umgebungsvariable POLIGLOTTA_TOKEN (nie im Chat oder in Git). In Authorization: Bearer ${POLIGLOTTA_TOKEN} liest ${...} diese Variable automatisch.",
    "Token hier einfügen, um den kopierten Befehl auszufüllen (optional, nur im Arbeitsspeicher dieses Tabs):",
    "API-Konfiguration kopieren",
    "Token-Berechtigungen: contrib:read · contrib:write · votes:write.",
    "Startseite öffnen, um das Token zu erstellen →",
  ],
  es: [
    "Contribuye a Poliglotta",
    "Desde el sitio",
    "Inicia sesión. Selecciona una traducción pendiente en Descargas o en la hoja de ruta. Propón un texto e indica si usaste IA. Un docente o editor lo revisará.",
    "Fork y pull request",
    "Crea y clona un fork. Elige una tarea libre, crea una rama y sigue CONTRIBUTING.md. Tras las pruebas abre una pull request hacia main.",
    "API y agentes LLM",
    "Inicia sesión y abre la sección de conexión LLM (Codex / AI). Genera un token personal pg_pat_… revocable, disponible también para estudiantes. Pásalo mediante POLIGLOTTA_TOKEN en el entorno del agente. Usa tu plan de IA y consulta la guía API para tareas, envíos y votos. Mantén el token privado.",
    "Lee AGENTS.md y CONTRIBUTING.md. Ejecuta npm run -s kanban -- next. Revisa incidencias y PR, elige una tarea libre y crea una rama desde upstream main. Implementa, verifica y actualiza Kanban. Ejecuta npm run tracker:sync, npm run verify y git diff --check. Informa ID, archivos, pruebas y riesgos; prepara un Conventional Commit en inglés y una PR borrador. Publica solo con mi autorización.",
    "Copiar prompt",
    "Copiado",
    "Selecciona el prompt para copiarlo manualmente.",
    "Inicio",
    "Guía API",
    "Comprueba personalmente la precisión, el origen y la licencia CC BY 4.0 o CC0 1.0. Las propuestas esperan revisión humana; colabora en las correcciones. Está prohibido votarse a uno mismo. Elo empieza en 1000 (400–2400) y ajusta el peso de votos tras los veredictos; no garantiza aprobación ni publicación.",
    "Clonar Poliglotta ↗",
    "Envía este texto a tu agente de código:",
    "Crea tu token personal (pg_pat_…) en tu perfil: abre la página de inicio, inicia sesión y elige “Connect your LLM (Codex / AI)”.",
    "Guarda el token en la variable de entorno POLIGLOTTA_TOKEN (nunca en el chat ni en Git). En Authorization: Bearer ${POLIGLOTTA_TOKEN}, ${...} lee esa variable automáticamente.",
    "Pega tu token aquí para completar el comando copiado (opcional, solo en memoria en esta pestaña):",
    "Copiar configuración API",
    "Permisos del token: contrib:read · contrib:write · votes:write.",
    "Abrir inicio para crear tu token →",
  ],
  fr: [
    "Contribuer à Poliglotta",
    "Sur le site",
    "Connectez-vous. Choisissez une traduction manquante dans les téléchargements ou la feuille de route. Proposez un texte et précisez toute aide de l’IA. L’équipe le vérifiera.",
    "Fork et pull request",
    "Créez et clonez un fork. Choisissez une tâche libre, créez une branche et suivez CONTRIBUTING.md. Après les tests, ouvrez une pull request vers main.",
    "API et agents LLM",
    "Connectez-vous et ouvrez la section de connexion LLM (Codex / AI). Générez un jeton personnel pg_pat_… révocable, accessible aussi aux étudiants. Transmettez-le via POLIGLOTTA_TOKEN dans l’environnement de votre agent. Utilisez votre propre offre IA et consultez la documentation pour les tâches, envois et votes. Gardez le jeton secret.",
    "Lis AGENTS.md et CONTRIBUTING.md. Exécute npm run -s kanban -- next. Vérifie les issues et PR ouvertes, choisis une tâche libre et crée une branche depuis upstream main. Implémente, vérifie, actualise le Kanban et lance npm run tracker:sync, npm run verify et git diff --check. Rapporte ID, fichiers, preuves et risques. Prépare un Conventional Commit en anglais et une PR brouillon. Publie uniquement avec mon autorisation.",
    "Copier le prompt",
    "Copié",
    "Sélectionnez le prompt pour le copier manuellement.",
    "Accueil",
    "Guide API",
    "Vérifiez vous-même l’exactitude, les sources et la licence CC BY 4.0 ou CC0 1.0. Les propositions attendent une validation humaine; corrigez-les avec les relecteurs. Le vote pour soi-même est interdit. Elo commence à 1000 (400–2400) et ajuste le poids des votes après les verdicts, sans garantir l’approbation ni la publication.",
    "Cloner Poliglotta ↗",
    "Envoyez ce texte à votre agent de code :",
    "Créez votre jeton personnel (pg_pat_…) dans votre profil : ouvrez l’accueil, connectez-vous et choisissez « Connect your LLM (Codex / AI) ».",
    "Enregistrez le jeton dans la variable d’environnement POLIGLOTTA_TOKEN (jamais dans le chat ni dans Git). Dans Authorization: Bearer ${POLIGLOTTA_TOKEN}, ${...} lit cette variable automatiquement.",
    "Collez votre jeton ici pour remplir la commande copiée (facultatif, conservé uniquement en mémoire dans cet onglet) :",
    "Copier la configuration API",
    "Portées du jeton : contrib:read · contrib:write · votes:write.",
    "Ouvrir l’accueil pour créer le jeton →",
  ],
  pt: [
    "Contribua para o Poliglotta",
    "No site",
    "Inicie sessão. Selecione uma tradução em falta nos downloads ou no roteiro. Envie o texto e indique se usou IA. A equipa irá revê-lo.",
    "Fork e pull request",
    "Crie e clone um fork. Escolha uma tarefa livre, crie uma branch e siga CONTRIBUTING.md. Após os testes, abra uma pull request para main.",
    "API e agentes LLM",
    "Inicie sessão e abra a ligação LLM (Codex / AI). Crie um token pessoal pg_pat_… revogável, disponível também para estudantes. Passe-o através de POLIGLOTTA_TOKEN no ambiente do agente. Use o seu plano de IA e o guia API para tarefas, envios e votos. Mantenha o token secreto.",
    "Leia AGENTS.md e CONTRIBUTING.md. Execute npm run -s kanban -- next. Verifique issues e PR abertas, escolha uma tarefa livre e crie um branch a partir de upstream main. Implemente, verifique, atualize o Kanban e execute npm run tracker:sync, npm run verify e git diff --check. Informe ID, ficheiros, evidências e riscos. Prepare um Conventional Commit em inglês e PR em rascunho. Publique apenas com a minha autorização.",
    "Copiar prompt",
    "Copiado",
    "Selecione o prompt para copiar manualmente.",
    "Início",
    "Guia API",
    "Verifique pessoalmente exatidão, proveniência e licença CC BY 4.0 ou CC0 1.0. As propostas aguardam revisão humana; colabore nas correções. Não pode votar no próprio trabalho. Elo começa em 1000 (400–2400) e ajusta o peso dos votos após os veredictos, sem garantir aprovação ou publicação.",
    "Clonar Poliglotta ↗",
    "Envie este texto ao seu agente de código:",
    "Crie o seu token pessoal (pg_pat_…) no perfil: abra a página inicial, inicie sessão e escolha “Connect your LLM (Codex / AI)”.",
    "Guarde o token na variável de ambiente POLIGLOTTA_TOKEN (nunca no chat nem no Git). Em Authorization: Bearer ${POLIGLOTTA_TOKEN}, ${...} lê essa variável automaticamente.",
    "Cole o token aqui para preencher o comando copiado (opcional, apenas em memória neste separador):",
    "Copiar configuração API",
    "Permissões do token: contrib:read · contrib:write · votes:write.",
    "Abrir início para criar o token →",
  ],
  nl: [
    "Bijdragen aan Poliglotta",
    "Op de website",
    "Meld je aan. Kies een ontbrekende vertaling bij Downloads of in de planning. Stuur je voorstel in en vermeld AI-gebruik. De redactie kijkt het na.",
    "Fork en pull request",
    "Maak en kloon een fork. Kies een vrije taak, maak een branch en volg CONTRIBUTING.md. Test en open een pull request naar main.",
    "API en LLM-agenten",
    "Log in en open de LLM-verbinding (Codex / AI). Maak een intrekbaar persoonlijk pg_pat_…-token, ook beschikbaar voor studenten. Geef het via POLIGLOTTA_TOKEN door in de agentomgeving. Gebruik je eigen AI-abonnement en de API-gids voor taken, inzendingen en stemmen. Houd het token geheim.",
    "Lees AGENTS.md en CONTRIBUTING.md. Voer npm run -s kanban -- next uit. Controleer open issues en PR’s, kies een vrije taak en maak een branch vanaf upstream main. Implementeer, controleer, werk Kanban bij en voer npm run tracker:sync, npm run verify en git diff --check uit. Rapporteer ID, bestanden, bewijs en risico’s. Bereid een Engelstalige Conventional Commit en concept-PR voor. Publiceer alleen met mijn toestemming.",
    "Prompt kopiëren",
    "Gekopieerd",
    "Selecteer de prompt om handmatig te kopiëren.",
    "Startpagina",
    "API-gids",
    "Controleer zelf juistheid, herkomst en de CC BY 4.0- of CC0 1.0-licentie. Voorstellen wachten op menselijke beoordeling; werk samen aan correcties. Stemmen op eigen werk is verboden. Elo begint op 1000 (400–2400) en past het stemgewicht na beoordelingen aan, zonder goedkeuring of publicatie te garanderen.",
    "Poliglotta klonen ↗",
    "Stuur deze tekst naar je code-agent:",
    "Maak je persoonlijke token (pg_pat_…) aan in je profiel: open de startpagina, log in en kies “Connect your LLM (Codex / AI)”.",
    "Bewaar het token in de omgevingsvariabele POLIGLOTTA_TOKEN (nooit in chat of Git). In Authorization: Bearer ${POLIGLOTTA_TOKEN} leest ${...} die variabele automatisch.",
    "Plak je token hier om het gekopieerde commando in te vullen (optioneel, alleen in het geheugen van dit tabblad):",
    "API-configuratie kopiëren",
    "Tokenrechten: contrib:read · contrib:write · votes:write.",
    "Open startpagina om je token te maken →",
  ],
  pl: [
    "Współtwórz Poliglotta",
    "Na stronie",
    "Zaloguj się. Wybierz brakujące tłumaczenie w sekcji pobierania lub w planie rozwoju. Prześlij tekst i wskaż użycie AI. Redakcja go sprawdzi.",
    "Fork i pull request",
    "Utwórz i sklonuj fork. Wybierz wolne zadanie, utwórz gałąź i postępuj według CONTRIBUTING.md. Po testach otwórz pull request do main.",
    "API i agenci LLM",
    "Zaloguj się i otwórz połączenie LLM (Codex / AI). Utwórz odwoływalny osobisty token pg_pat_…, dostępny również uczniom. Przekaż go jako POLIGLOTTA_TOKEN w środowisku agenta. Korzystaj z własnego planu AI i poradnika API do zadań, zgłoszeń i głosowania. Zachowaj token w tajemnicy.",
    "Przeczytaj AGENTS.md i CONTRIBUTING.md. Uruchom npm run -s kanban -- next. Sprawdź otwarte zgłoszenia i PR, wybierz wolne zadanie i utwórz gałąź z upstream main. Zaimplementuj, sprawdź, zaktualizuj Kanban i uruchom npm run tracker:sync, npm run verify oraz git diff --check. Podaj ID, pliki, dowody i ryzyka. Przygotuj angielski Conventional Commit i roboczy PR. Publikuj tylko za moją zgodą.",
    "Kopiuj prompt",
    "Skopiowano",
    "Zaznacz prompt, aby skopiować ręcznie.",
    "Strona główna",
    "Poradnik API",
    "Osobiście sprawdź poprawność, pochodzenie i licencję CC BY 4.0 lub CC0 1.0. Propozycje czekają na ludzką recenzję; współpracuj przy poprawkach. Głosowanie na własną pracę jest zabronione. Elo zaczyna się od 1000 (400–2400) i zmienia wagę głosów po werdyktach, bez gwarancji akceptacji lub publikacji.",
    "Sklonuj Poliglotta ↗",
    "Wyślij ten tekst do swojego agenta kodu:",
    "Utwórz osobisty token (pg_pat_…) w profilu: otwórz stronę główną, zaloguj się i wybierz „Connect your LLM (Codex / AI)”.",
    "Zapisz token w zmiennej środowiskowej POLIGLOTTA_TOKEN (nigdy na czacie ani w Git). W Authorization: Bearer ${POLIGLOTTA_TOKEN} zapis ${...} automatycznie odczytuje tę zmienną.",
    "Wklej token tutaj, aby uzupełnić kopiowane polecenie (opcjonalnie, tylko w pamięci tej karty):",
    "Kopiuj konfigurację API",
    "Uprawnienia tokena: contrib:read · contrib:write · votes:write.",
    "Otwórz stronę główną, aby utworzyć token →",
  ],
  ru: [
    "Участвуйте в Poliglotta",
    "На сайте",
    "Войдите и выберите недостающий перевод на странице загрузок или в плане развития. Отправьте свой вариант и укажите использование ИИ. Редактор проверит текст.",
    "Форк и пул-реквест",
    "Создайте и клонируйте форк. Выберите свободную задачу, создайте ветку и следуйте CONTRIBUTING.md. После тестов откройте пул-реквест в main.",
    "API и агенты LLM",
    "Войдите и откройте подключение LLM (Codex / AI). Создайте отзывный личный токен pg_pat_…, доступный и ученикам. Передайте его через POLIGLOTTA_TOKEN в окружении агента. Используйте свой тариф ИИ и руководство API для задач, отправки и голосования. Храните токен в тайне.",
    "Прочитай AGENTS.md и CONTRIBUTING.md. Выполни npm run -s kanban -- next. Проверь открытые задачи и PR, выбери свободную задачу и создай ветку от upstream main. Реализуй, проверь, обнови Kanban и выполни npm run tracker:sync, npm run verify и git diff --check. Укажи ID, файлы, доказательства и риски. Подготовь Conventional Commit на английском и черновик PR. Публикуй только с моего разрешения.",
    "Копировать промпт",
    "Скопировано",
    "Выделите промпт для копирования вручную.",
    "Главная",
    "Руководство API",
    "Лично проверьте точность, происхождение и лицензию CC BY 4.0 или CC0 1.0. Предложения ждут проверки человеком; исправляйте их вместе с проверяющими. Голосовать за свою работу запрещено. Elo начинается с 1000 (400–2400) и меняет вес голосов после решений, не гарантируя одобрения или публикации.",
    "Клонировать Poliglotta ↗",
    "Отправьте этот текст своему агенту кода:",
    "Создайте личный токен (pg_pat_…) в профиле: откройте главную, войдите и выберите «Connect your LLM (Codex / AI)».",
    "Сохраните токен в переменной окружения POLIGLOTTA_TOKEN (не в чате и не в Git). В Authorization: Bearer ${POLIGLOTTA_TOKEN} запись ${...} автоматически подставляет эту переменную.",
    "Вставьте токен сюда, чтобы заполнить копируемую команду (необязательно, хранится только в памяти вкладки):",
    "Копировать настройки API",
    "Права токена: contrib:read · contrib:write · votes:write.",
    "Открыть главную и создать токен →",
  ],
  tr: [
    "Poliglotta’ya katkıda bulunun",
    "Web sitesinde",
    "Giriş yapın. İndirmelerde veya yol haritasında eksik çeviriyi seçin. Önerinizi gönderin ve yapay zekâ kullandıysanız belirtin. Editör inceleyecektir.",
    "Fork ve pull request",
    "Bir fork oluşturup klonlayın. Boş bir görev seçin, dal oluşturun ve CONTRIBUTING.md adımlarını izleyin. Testlerden sonra main için pull request açın.",
    "API ve LLM ajanları",
    "Oturum açın ve LLM bağlantısını (Codex / AI) açın. Öğrencilere de açık, iptal edilebilir kişisel pg_pat_… belirteci oluşturun. Aracının ortamına POLIGLOTTA_TOKEN olarak iletin. Kendi AI planınızı ve görevler, gönderimler, oylar için API rehberini kullanın. Belirteci gizli tutun.",
    "AGENTS.md ve CONTRIBUTING.md dosyalarını oku. npm run -s kanban -- next komutunu çalıştır. Açık sorunları ve PR’leri kontrol et, boş bir görev seç ve upstream main üzerinden dal aç. Uygula, doğrula, Kanban’ı güncelle; npm run tracker:sync, npm run verify ve git diff --check çalıştır. ID, dosyalar, kanıtlar ve riskleri bildir. İngilizce Conventional Commit ve taslak PR hazırla. Sadece iznimle yayımla.",
    "İstemi kopyala",
    "Kopyalandı",
    "Elle kopyalamak için istemi seçin.",
    "Ana sayfa",
    "API rehberi",
    "Doğruluğu, kaynağı ve CC BY 4.0 veya CC0 1.0 lisansını bizzat kontrol edin. Öneriler insan incelemesini bekler; düzeltmelerde işbirliği yapın. Kendi katkınıza oy vermek yasaktır. Elo 1000’den başlar (400–2400) ve kararlar sonrası oy ağırlığını ayarlar; onay veya yayın garantisi vermez.",
    "Poliglotta’yı klonla ↗",
    "Bu metni kodlama ajanınıza gönderin:",
    "Profilinizde kişisel belirtecinizi (pg_pat_…) oluşturun: ana sayfayı açın, giriş yapın ve “Connect your LLM (Codex / AI)” bölümünü seçin.",
    "Belirteci POLIGLOTTA_TOKEN ortam değişkeninde saklayın (sohbette veya Git’te asla). Authorization: Bearer ${POLIGLOTTA_TOKEN} içinde ${...} bu değişkeni otomatik okur.",
    "Kopyalanacak komutu doldurmak için belirteci buraya yapıştırın (isteğe bağlı, yalnızca bu sekmenin belleğinde tutulur):",
    "API kurulumunu kopyala",
    "Belirteç izinleri: contrib:read · contrib:write · votes:write.",
    "Belirteç oluşturmak için ana sayfayı aç →",
  ],
  ar: [
    "ساهم في Poliglotta",
    "عبر الموقع",
    "سجّل الدخول واختر ترجمة مفقودة في التنزيلات أو خطة التطوير. أرسل اقتراحك واذكر إن استخدمت الذكاء الاصطناعي. سيراجعه محرر أو معلّم.",
    "نسخة متفرعة وطلب دمج",
    "أنشئ نسخة متفرعة واستنسخها. اختر مهمة متاحة وأنشئ فرعًا واتبع CONTRIBUTING.md. بعد الاختبارات افتح طلب دمج في main.",
    "واجهة API ووكلاء LLM",
    "سجّل الدخول وافتح قسم ربط LLM (Codex / AI). أنشئ رمزاً شخصياً قابلاً للإلغاء pg_pat_… متاحاً للطلاب أيضاً. مرره عبر POLIGLOTTA_TOKEN في بيئة الوكيل. استخدم خطتك الخاصة ودليل API للمهام والإرسال والتصويت. حافظ على سرية الرمز.",
    "اقرأ AGENTS.md و CONTRIBUTING.md. شغّل npm run -s kanban -- next. تحقق من القضايا وطلبات الدمج المفتوحة واختر مهمة متاحة وأنشئ فرعاً من upstream main. نفّذ وتحقق وحدّث Kanban وشغّل npm run tracker:sync و npm run verify و git diff --check. أبلغ عن المعرّف والملفات والأدلة والمخاطر. جهّز Conventional Commit بالإنجليزية ومسودة طلب دمج. لا تنشر إلا بإذني.",
    "نسخ الطلب",
    "تم النسخ",
    "حدد الطلب لنسخه يدوياً.",
    "الصفحة الرئيسية",
    "دليل API",
    "تحقق شخصياً من الدقة والمصدر وترخيص CC BY 4.0 أو CC0 1.0. تبقى المقترحات بانتظار المراجعة البشرية؛ تعاون مع المراجعين للتصحيح. يمنع التصويت للعمل الخاص بك. يبدأ Elo من 1000 (400–2400) ويعدل وزن الأصوات بعد القرارات دون ضمان الموافقة أو النشر.",
    "استنساخ Poliglotta ↗",
    "أرسل هذا النص إلى وكيل البرمجة:",
    "أنشئ رمزك الشخصي (pg_pat_…) من ملفك: افتح الصفحة الرئيسية وسجّل الدخول ثم اختر «Connect your LLM (Codex / AI)».",
    "احفظ الرمز في متغير البيئة POLIGLOTTA_TOKEN (وليس في المحادثة أو Git). في Authorization: Bearer ${POLIGLOTTA_TOKEN} يقرأ الرمز ${...} هذا المتغير تلقائياً.",
    "ألصق الرمز هنا لملء الأمر المنسوخ (اختياري، يبقى في ذاكرة هذا التبويب فقط):",
    "نسخ إعداد API",
    "صلاحيات الرمز: contrib:read · contrib:write · votes:write.",
    "افتح الرئيسية لإنشاء الرمز →",
  ],
  hi: [
    "Poliglotta में योगदान दें",
    "वेबसाइट पर",
    "साइन इन करें। डाउनलोड या रोडमैप में अनुपलब्ध अनुवाद चुनें। अपना सुझाव भेजें और AI के उपयोग का उल्लेख करें। संपादक इसकी जाँच करेंगे।",
    "फ़ोर्क और पुल अनुरोध",
    "फ़ोर्क बनाएँ और क्लोन करें। उपलब्ध कार्य चुनें, शाखा बनाएँ और CONTRIBUTING.md पढ़ें। परीक्षण के बाद main पर पुल अनुरोध खोलें।",
    "API और LLM एजेंट",
    "साइन इन करें और LLM कनेक्शन (Codex / AI) खोलें। छात्रों के लिए भी उपलब्ध, रद्द करने योग्य व्यक्तिगत pg_pat_… टोकन बनाएँ। एजेंट के परिवेश में POLIGLOTTA_TOKEN से दें। अपना AI प्लान और कार्य, सबमिशन व वोट के लिए API गाइड उपयोग करें। टोकन निजी रखें।",
    "AGENTS.md और CONTRIBUTING.md पढ़ो। npm run -s kanban -- next चलाओ। खुले मुद्दे और PR जाँचकर खाली कार्य चुनो और upstream main से ब्रांच बनाओ। लागू करो, जाँचो, Kanban अपडेट करो और npm run tracker:sync, npm run verify, git diff --check चलाओ। ID, फ़ाइलें, प्रमाण और जोखिम बताओ। अंग्रेज़ी Conventional Commit और ड्राफ्ट PR तैयार करो। केवल मेरी अनुमति से प्रकाशित करो।",
    "प्रॉम्प्ट कॉपी करें",
    "कॉपी हो गया",
    "मैन्युअल कॉपी के लिए प्रॉम्प्ट चुनें।",
    "मुखपृष्ठ",
    "API गाइड",
    "सटीकता, स्रोत और CC BY 4.0 या CC0 1.0 लाइसेंस स्वयं जाँचें। प्रस्ताव मानवीय समीक्षा की प्रतीक्षा करते हैं; सुधार के लिए समीक्षकों के साथ काम करें। अपने काम पर मतदान वर्जित है। Elo 1000 से शुरू होता है (400–2400) और निर्णयों के बाद मत का भार समायोजित करता है; स्वीकृति या प्रकाशन की गारंटी नहीं देता।",
    "Poliglotta क्लोन करें ↗",
    "यह टेक्स्ट अपने कोडिंग एजेंट को भेजें:",
    "अपनी प्रोफ़ाइल में व्यक्तिगत टोकन (pg_pat_…) बनाएँ: मुखपृष्ठ खोलें, साइन इन करें और “Connect your LLM (Codex / AI)” चुनें।",
    "टोकन को POLIGLOTTA_TOKEN एनवायरनमेंट वेरिएबल में रखें (चैट या Git में कभी नहीं)। Authorization: Bearer ${POLIGLOTTA_TOKEN} में ${...} उस वेरिएबल को स्वतः पढ़ता है।",
    "कॉपी किए जाने वाले कमांड को भरने के लिए टोकन यहाँ पेस्ट करें (वैकल्पिक, केवल इस टैब की मेमोरी में रहता है):",
    "API सेटअप कॉपी करें",
    "टोकन अनुमतियाँ: contrib:read · contrib:write · votes:write.",
    "टोकन बनाने के लिए मुखपृष्ठ खोलें →",
  ],
  ja: [
    "Poliglotta に貢献する",
    "サイトから",
    "ログインし、ダウンロードまたはロードマップで未翻訳の項目を選びます。AI の使用を明記して翻訳を送信すると、編集者が確認します。",
    "フォークとプルリクエスト",
    "フォークを作成してクローンします。未担当のタスクを選び、ブランチを作成して CONTRIBUTING.md に従います。テスト後に main へプルリクエストを送ります。",
    "API と LLM エージェント",
    "ログインし LLM 接続（Codex / AI）を開きます。学習者も利用できる取消可能な個人トークン pg_pat_… を生成し、エージェントの環境変数 POLIGLOTTA_TOKEN に渡します。自分の AI プランを使い、タスク・投稿・投票は API ガイドを参照してください。トークンは秘密にしてください。",
    "AGENTS.md と CONTRIBUTING.md を読み、npm run -s kanban -- next を実行。未解決の Issue と PR を確認し、未着手タスクを選び upstream main からブランチを作成。実装と検証を行い、Kanban を更新し npm run tracker:sync、npm run verify、git diff --check を実行。ID、ファイル、検証結果、リスクを報告し、英語の Conventional Commit とドラフト PR を準備。公開は私の許可がある場合のみ行う。",
    "プロンプトをコピー",
    "コピーしました",
    "手動でコピーするにはプロンプトを選択してください。",
    "ホーム",
    "API ガイド",
    "正確さ、出典、CC BY 4.0 または CC0 1.0 ライセンスを自分で確認します。提案は人による審査を待ち、審査者と協力して修正します。自己投票は禁止です。Elo は1000から開始（400–2400）し、判定後に投票の重みを調整します。承認や公開を保証しません。",
    "Poliglotta をクローン ↗",
    "このテキストをコーディングエージェントに送ってください:",
    "プロフィールから個人トークン（pg_pat_…）を作成します。ホームを開き、ログインして「Connect your LLM (Codex / AI)」を選んでください。",
    "トークンを環境変数 POLIGLOTTA_TOKEN に保存します（チャットや Git には入れないでください）。Authorization: Bearer ${POLIGLOTTA_TOKEN} の ${...} がその変数を自動で読み込みます。",
    "コピー用コマンドに反映するトークンを入力（任意・このタブのメモリ内のみ）:",
    "API 設定をコピー",
    "トークン権限: contrib:read · contrib:write · votes:write.",
    "ホームを開いてトークンを作成 →",
  ],
  ko: [
    "Poliglotta에 기여하기",
    "웹사이트에서",
    "로그인한 뒤 다운로드 또는 로드맵에서 누락된 번역을 선택하세요. 번역을 제안하고 AI 사용 여부를 밝히면 편집자가 검토합니다.",
    "포크 및 풀 리퀘스트",
    "포크를 만들고 복제하세요. 담당자가 없는 작업을 고르고 브랜치를 만든 뒤 CONTRIBUTING.md를 따르세요. 테스트 후 main으로 풀 리퀘스트를 여세요.",
    "API 및 LLM 에이전트",
    "로그인 후 LLM 연결(Codex / AI)을 여세요. 학생도 사용 가능한 철회 가능한 개인 토큰 pg_pat_…을 생성하세요. 에이전트 환경에 POLIGLOTTA_TOKEN으로 전달하세요. 자신의 AI 요금제를 사용하고 작업, 제출, 투표는 API 가이드를 참조하세요. 토큰은 비밀로 유지하세요.",
    "AGENTS.md 및 CONTRIBUTING.md를 읽고 npm run -s kanban -- next를 실행해. 열린 이슈와 PR을 확인해 미할당 작업을 선택하고 upstream main에서 브랜치를 만들어. 구현하고 검증하고 Kanban을 갱신한 뒤 npm run tracker:sync, npm run verify, git diff --check를 실행해. 작업 ID, 파일, 증거 및 위험을 보고해. 영어 Conventional Commit과 초안 PR을 준비해. 내 허가가 있을 때만 게시해.",
    "프롬프트 복사",
    "복사됨",
    "직접 복사하려면 프롬프트를 선택하세요.",
    "홈",
    "API 가이드",
    "정확성, 출처 및 CC BY 4.0 또는 CC0 1.0 라이선스를 직접 확인하세요. 제안은 인간의 검토를 기다리며 검토자와 함께 수정합니다. 자기 투표는 금지됩니다. Elo는 1000에서 시작(400–2400)하여 판정 후 투표 가중치를 조정하며 승인 또는 게시를 보장하지 않습니다.",
    "Poliglotta 복제 ↗",
    "이 텍스트를 코딩 에이전트에 보내세요:",
    "프로필에서 개인 토큰(pg_pat_…)을 만드세요: 홈을 열고 로그인한 뒤 ‘Connect your LLM (Codex / AI)’를 선택하세요.",
    "토큰을 환경 변수 POLIGLOTTA_TOKEN에 저장하세요(채팅이나 Git에 넣지 마세요). Authorization: Bearer ${POLIGLOTTA_TOKEN}의 ${...}가 해당 변수를 자동으로 읽습니다.",
    "복사할 명령을 채우려면 여기에 토큰을 붙여넣으세요(선택 사항, 이 탭의 메모리에만 유지):",
    "API 설정 복사",
    "토큰 권한: contrib:read · contrib:write · votes:write.",
    "홈을 열어 토큰 만들기 →",
  ],
  zh: [
    "为 Poliglotta 作贡献",
    "在网站上",
    "登录后，在下载页或路线图中选择缺失的翻译。提交译文并说明是否使用了 AI，教师或编辑会进行审核。",
    "派生仓库与拉取请求",
    "派生并克隆仓库。选择无人认领的任务，创建分支并遵循 CONTRIBUTING.md。测试后向 main 提交拉取请求。",
    "API 与 LLM 智能体",
    "登录并打开 LLM 连接（Codex / AI）。生成可撤销的个人 pg_pat_… 令牌，学生也可使用。通过代理环境变量 POLIGLOTTA_TOKEN 提供令牌。使用自己的 AI 套餐，并查阅 API 指南了解任务、提交和投票。令牌请保密。",
    "阅读 AGENTS.md 和 CONTRIBUTING.md。运行 npm run -s kanban -- next。检查开放的议题和 PR，选择一个无人认领的任务，从 upstream main 创建分支。实现并验证，更新 Kanban，运行 npm run tracker:sync、npm run verify 和 git diff --check。报告任务 ID、文件、证据和风险。准备英文 Conventional Commit 和 PR 草稿。只有得到我的授权才可发布。",
    "复制提示词",
    "已复制",
    "选择提示词以手动复制。",
    "首页",
    "API 指南",
    "亲自核查准确性、来源及 CC BY 4.0 或 CC0 1.0 许可证。提案等待人工审核，请与审核者合作修正。禁止为自己的贡献投票。Elo 从 1000 开始（400–2400），在裁决后调整投票权重，不保证批准或发布。",
    "克隆 Poliglotta ↗",
    "将以下文本发送给你的编程代理：",
    "在个人资料中创建个人令牌（pg_pat_…）：打开首页，登录并选择“Connect your LLM (Codex / AI)”。",
    "将令牌保存到环境变量 POLIGLOTTA_TOKEN 中（切勿放入聊天或 Git）。在 Authorization: Bearer ${POLIGLOTTA_TOKEN} 中，${...} 会自动读取该变量。",
    "在此粘贴令牌以填入复制的命令（可选，仅保存在当前标签页内存中）：",
    "复制 API 配置",
    "令牌权限：contrib:read · contrib:write · votes:write.",
    "打开首页创建令牌 →",
  ],
}
const css = `
.contribute-intro { margin-block: 1.3rem 2rem; }
.contribute-intro h1 { font: normal clamp(2rem,4vw,3rem)/1.15 var(--font-serif); margin: 0 0 .5rem; }
.contribute-card { background:var(--card); border:1px solid var(--rule); border-radius:.85rem; padding:clamp(1rem,3vw,1.5rem); margin-block:1rem; overflow-wrap:anywhere; }
.contribute-card h2 { display:flex; align-items:center; gap:.65rem; font:normal 1.5rem/1.3 var(--font-serif); margin:0 0 .75rem; }
.contribute-card h2 svg { width:1.35rem; height:1.35rem; flex:none; color:var(--accent); }
.contribute-card p { color:var(--muted); line-height:1.55; margin-block:0 .75rem; }
.contribute-actions { display:flex; flex-wrap:wrap; gap:.65rem; margin-block:.75rem 0; }
.contribute-card a { color:var(--accent); text-underline-offset:.18em; }
.contribute-actions a { display:inline-flex; align-items:center; gap:.5rem; padding:.55rem .9rem; border:1px solid var(--rule); border-radius:.5rem; background:var(--surface); color:var(--ink); font:600 .9rem/1.3 var(--font-sans); text-decoration:none; transition:border-color .15s, color .15s, background .15s; }
.contribute-actions a:hover { color:var(--accent); border-color:var(--accent); background:var(--surface-hover); }
.contribute-actions a svg { width:1.05rem; height:1.05rem; flex:none; }
.contribute-actions a .logo-p { width:auto; height:1.05em; margin-inline-end:0; transform:none; }
.contribute-prompt-lead { margin-block:1rem .45rem !important; font-size:.9rem; font-weight:600; color:var(--ink) !important; }
.contribute-steps { margin:0 0 .9rem; padding-inline-start:1.25rem; display:grid; gap:.5rem; color:var(--muted); font-size:.93rem; line-height:1.5; }
.contribute-steps a { font-weight:600; }
.contribute-token-box { display:grid; gap:.35rem; margin-block:.25rem .75rem; }
.contribute-token-label { font-size:.86rem; font-weight:600; color:var(--ink); }
.contribute-token-input { width:100%; max-width:30rem; min-height:2.45rem; padding:.45rem .75rem; border:1px solid var(--rule); border-radius:.5rem; background:var(--paper); color:var(--ink); font:.88rem/1.3 var(--font-mono); direction:ltr; }
.contribute-token-input:focus-visible { outline:2px solid var(--accent); outline-offset:2px; }
.contribute-card pre { border:1px solid var(--rule); padding:1rem; border-radius:.5rem; background:var(--surface); white-space:pre-wrap; overflow-wrap:anywhere; font:.88rem/1.6 var(--font-mono); min-width:0; margin:0; }
.contribute-card .code-copy-wrap pre { padding-inline-end:3rem; }
.contribute-copy-status { display:block; font-size:.84rem; color:var(--muted); margin-block:.3rem .4rem; }
.contribute-copy-status:empty { display:none; }
.contribute-scopes { font-size:.86rem; color:var(--muted); }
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
      <h2>${ICONS.author}${label(1)}</h2><p>${label(2)}</p>
      <div class="contribute-actions"><a href="../index.html">${ICONS.home}${label(11)}</a></div>
    </section>
    <section class="contribute-card">
      <h2>${ICONS.github}${label(3)}</h2><p>${label(4)}</p>
      <div class="contribute-actions">
        <a href="https://github.com/vesta-learning/poliglotta" target="_blank" rel="noopener noreferrer">${LOGO_SVG}${label(14)}</a>
      </div>
      <p class="contribute-prompt-lead">${label(15)}</p>
      <div class="code-copy-wrap">
        <pre id="contribute-prompt" dir="auto">${label(7)}</pre>
        <button type="button" class="code-copy-btn" data-copy-target="contribute-prompt" data-copy-status="contribute-copy-status" data-copy-label-idx="8" id="contribute-copy" aria-label="${escapeHtml(contributeCopy.it[8])}">${copyIcon}</button>
      </div>
      <span class="contribute-copy-status" id="contribute-copy-status" role="status"></span>
    </section>
    <section class="contribute-card">
      <h2>${ICONS.api}${label(5)}</h2>
      <p>${label(6)}</p>
      <ol class="contribute-steps">
        <li>${label(16)} <a href="../index.html">${label(21)}</a></li>
        <li>${label(17)}</li>
      </ol>
      <div class="contribute-token-box">
        <label class="contribute-token-label" for="contribute-token-input">${label(18)}</label>
        <input class="contribute-token-input" id="contribute-token-input" type="password" autocomplete="off" spellcheck="false" placeholder="pg_pat_...">
      </div>
      <div class="code-copy-wrap">
        <pre id="contribute-api-snippet" dir="ltr"><code>export POLIGLOTTA_TOKEN="<span id="contribute-token-display">pg_pat_&lt;64 hex&gt;</span>"
Authorization: Bearer \${POLIGLOTTA_TOKEN}

GET  <a href="https://staff.poliglotta.org/api/contrib/guide" target="_blank" rel="noopener noreferrer">https://staff.poliglotta.org/api/contrib/guide</a>
GET  /api/contrib/tasks?course=en&amp;locale=it
POST /api/contrib/submit
GET  /api/contrib/submissions?mine=1</code></pre>
        <button type="button" class="code-copy-btn" data-copy-target="contribute-api-snippet" data-copy-status="contribute-api-copy-status" data-copy-label-idx="19" id="contribute-api-copy" aria-label="${escapeHtml(contributeCopy.it[19])}">${copyIcon}</button>
      </div>
      <span class="contribute-copy-status" id="contribute-api-copy-status" role="status"></span>
      <p class="contribute-scopes">${label(20)}</p>
      <p>${label(13)}</p>
      <div class="contribute-actions"><a href="../api/index.html">${ICONS.api}${label(12)}</a></div>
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
          if (status) status.textContent = copy[locale][9]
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
          if (status) status.textContent = copy[locale][10]
        }
      })
    })
  })()`
  const html = await renderStaticPage({
    baseDir,
    title: 'Poliglotta · Contribuisci',
    crumb: contributeCopy.it[0],
    pageCss: css,
    extraCssFiles: ['scripts/ui/code-preview.css'],
    bodyHtml,
    extraScript,
  })
  await writeFile(join(outDir, 'index.html'), html)
}
