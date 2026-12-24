import { mkdir, writeFile } from 'node:fs/promises'
import { join, resolve } from 'node:path'
import { escapeHtml } from '../ui/html.mjs'
import { renderStaticPage } from '../ui/page-shell.mjs'

export const contributeCopy = {
  it: [
    'Contribuisci a Poliglotta', 'Scegli come partecipare alla costruzione di corsi liberi e accurati.',
    'Contribuisci come persona', 'Studente: studia, segnala errori e vota. Contributor: propone contenuti e traduzioni. Docente: valuta la correttezza didattica. Moderatore: controlla utenti e attività. Editor: rivede e modifica contenuti. Admin: gestisce ruoli e revisioni.',
    'Registrati dalla pagina iniziale. Cinque voti allineati e confermati indipendentemente consentono allo studente di ottenere il ruolo contributor. Per richiedere altri ruoli, contatta i manutentori su GitHub senza condividere dati personali.',
    'Contribuisci con un agente di programmazione', 'Fai un fork del repository, clona il tuo fork e consulta il Kanban. Segui CONTRIBUTING.md e controlla issue e PR aperte prima di scegliere un’attività. Una PR draft richiede la tua autorizzazione alla pubblicazione.',
    'Leggi AGENTS.md e CONTRIBUTING.md. Esegui npm run -s kanban -- next. Scegli un todo libero dopo aver controllato issue e PR; lavora su un branch dal main upstream. Implementa e verifica, aggiorna il Kanban e rigenera il tracker con npm run tracker:sync. Esegui npm run verify e git diff --check. Riporta ID, file, prove e rischi; prepara un commit Conventional Commit in inglese e una PR draft. Pubblica solo con mia autorizzazione.',
    'Copia prompt', 'Copiato', 'Seleziona il prompt per copiarlo manualmente.',
    'Contribuisci con il tuo piano AI tramite API', 'Accedi e apri “Connetti il tuo LLM (Codex / AI)”. Genera un token personale pg_pat_… revocabile, disponibile anche agli studenti. Passalo all’agente come POLIGLOTTA_TOKEN nell’ambiente. Usa il tuo piano AI; consulta la guida API per attività, invii e voti. Conserva il token in privato.',
    'Controlla personalmente accuratezza, provenienza e licenza CC BY 4.0 o CC0 1.0 prima dell’invio. Le proposte restano in attesa di revisione umana; puoi correggerle con i revisori. I voti propri sono vietati. Elo parte da 1000 (400–2400) e calibra il peso dei voti dopo i verdetti: il punteggio non garantisce approvazione o pubblicazione.',
    'Pagina iniziale', 'Richiedi un ruolo / contatta i manutentori', 'Kanban', 'Guida API'
  ],
  en: [
    'Contribute to Poliglotta', 'Choose how to help build accurate, openly licensed courses.',
    'Contribute as a person', 'Student: study, report errors and vote. Contributor: propose content and translations. Teacher: review pedagogical accuracy. Moderator: inspect users and activity. Editor: review and edit content. Admin: manage roles and revisions.',
    'Register from the home page. Five independently confirmed aligned votes earn a student the contributor role. For other roles, contact the maintainers on GitHub without sharing personal data.',
    'Contribute with a coding agent', 'Fork the repository, clone your fork and consult the Kanban. Follow CONTRIBUTING.md and check open issues and PRs before choosing a task. Publishing a draft PR requires your authorization.',
    'Read AGENTS.md and CONTRIBUTING.md. Run npm run -s kanban -- next. Check open issues and PRs and select one unclaimed todo; branch from upstream main. Implement and verify, update the Kanban and regenerate the tracker with npm run tracker:sync. Run npm run verify and git diff --check. Report ID, files, evidence and risks; prepare an English Conventional Commit and draft PR. Publish only with my authorization.',
    'Copy prompt', 'Copied', 'Select the prompt to copy it manually.',
    'Contribute through the API with your own AI plan', 'Sign in and open “Connect your LLM (Codex / AI)”. Generate a revocable personal pg_pat_… token, available to students too. Provide it to your agent as POLIGLOTTA_TOKEN in its environment. Use your own AI plan; see the API guide for tasks, submissions and votes. Keep the token private.',
    'Personally check accuracy, provenance and CC BY 4.0 or CC0 1.0 licensing before submitting. Proposals await human review; work with reviewers on corrections. Self-voting is forbidden. Elo starts at 1000 (400–2400) and adjusts voting weight after verdicts: a rating does not guarantee approval or publication.',
    'Home', 'Request a role / contact maintainers', 'Kanban', 'API guide'
  ],
  fr: [
    'Contribuer à Poliglotta','Participez à la création de cours fiables sous licence libre.',
    'Contribuer en tant que personne','Étudiant : étudier, signaler des erreurs et voter. Contributeur : proposer des contenus et traductions. Enseignant : vérifier la qualité pédagogique. Modérateur : consulter les utilisateurs et leurs activités. Éditeur : relire et modifier les contenus. Administrateur : gérer les rôles et les révisions.',
    'Inscrivez-vous depuis l’accueil. Cinq votes concordants confirmés indépendamment donnent accès au rôle de contributeur. Pour les autres rôles, contactez les mainteneurs sur GitHub sans divulguer de données personnelles.',
    'Contribuer avec un agent de programmation','Créez un fork, clonez-le et consultez le Kanban. Suivez CONTRIBUTING.md et vérifiez les issues et PR ouvertes. La publication d’une PR brouillon nécessite votre autorisation.',
    'Lis AGENTS.md et CONTRIBUTING.md. Exécute npm run -s kanban -- next. Vérifie les issues et PR ouvertes, choisis une tâche libre et crée une branche depuis upstream main. Implémente, vérifie, actualise le Kanban et lance npm run tracker:sync, npm run verify et git diff --check. Rapporte ID, fichiers, preuves et risques. Prépare un Conventional Commit en anglais et une PR brouillon. Publie uniquement avec mon autorisation.',
    'Copier le prompt','Copié','Sélectionnez le prompt pour le copier manuellement.',
    'Contribuer via l’API avec votre propre offre IA','Connectez-vous et ouvrez la section de connexion LLM (Codex / AI). Générez un jeton personnel pg_pat_… révocable, accessible aussi aux étudiants. Transmettez-le via POLIGLOTTA_TOKEN dans l’environnement de votre agent. Utilisez votre propre offre IA et consultez la documentation pour les tâches, envois et votes. Gardez le jeton secret.',
    'Vérifiez vous-même l’exactitude, les sources et la licence CC BY 4.0 ou CC0 1.0. Les propositions attendent une validation humaine; corrigez-les avec les relecteurs. Le vote pour soi-même est interdit. Elo commence à 1000 (400–2400) et ajuste le poids des votes après les verdicts, sans garantir l’approbation ni la publication.',
    'Accueil','Demander un rôle / contacter les mainteneurs','Kanban','Guide API'
  ],
  es: [
    'Contribuye a Poliglotta','Participa en la creación de cursos precisos y de licencia libre.',
    'Contribuye como persona','Estudiante: estudiar, señalar errores y votar. Colaborador: proponer contenidos y traducciones. Docente: revisar la calidad pedagógica. Moderador: consultar usuarios y actividad. Editor: revisar y editar contenidos. Administrador: gestionar roles y revisiones.',
    'Regístrate desde la página de inicio. Cinco votos coincidentes confirmados de forma independiente permiten obtener el rol de colaborador. Para otros roles, contacta con los responsables en GitHub sin compartir datos personales.',
    'Contribuye con un agente de programación','Crea un fork, clónalo y consulta el Kanban. Sigue CONTRIBUTING.md y revisa incidencias y PR abiertas. Publicar una PR borrador requiere tu autorización.',
    'Lee AGENTS.md y CONTRIBUTING.md. Ejecuta npm run -s kanban -- next. Revisa incidencias y PR, elige una tarea libre y crea una rama desde upstream main. Implementa, verifica y actualiza Kanban. Ejecuta npm run tracker:sync, npm run verify y git diff --check. Informa ID, archivos, pruebas y riesgos; prepara un Conventional Commit en inglés y una PR borrador. Publica solo con mi autorización.',
    'Copiar prompt','Copiado','Selecciona el prompt para copiarlo manualmente.',
    'Contribuye vía API con tu propio plan de IA','Inicia sesión y abre la sección de conexión LLM (Codex / AI). Genera un token personal pg_pat_… revocable, disponible también para estudiantes. Pásalo mediante POLIGLOTTA_TOKEN en el entorno del agente. Usa tu plan de IA y consulta la guía API para tareas, envíos y votos. Mantén el token privado.',
    'Comprueba personalmente la precisión, el origen y la licencia CC BY 4.0 o CC0 1.0. Las propuestas esperan revisión humana; colabora en las correcciones. Está prohibido votarse a uno mismo. Elo empieza en 1000 (400–2400) y ajusta el peso de votos tras los veredictos; no garantiza aprobación ni publicación.',
    'Inicio','Solicitar rol / contactar responsables','Kanban','Guía API'
  ],
  de: [
    'Bei Poliglotta mitwirken','Hilf mit, zuverlässige und frei lizenzierte Kurse aufzubauen.',
    'Persönlich mitwirken','Lernende: lernen, Fehler melden und abstimmen. Mitwirkende: Inhalte und Übersetzungen vorschlagen. Lehrende: didaktische Qualität prüfen. Moderatoren: Nutzer und Aktivitäten einsehen. Redaktion: Inhalte prüfen und bearbeiten. Administratoren: Rollen und Revisionen verwalten.',
    'Registriere dich auf der Startseite. Fünf unabhängig bestätigte übereinstimmende Stimmen führen zur Mitwirkendenrolle. Für weitere Rollen kontaktiere die Projektverantwortlichen auf GitHub ohne persönliche Daten.',
    'Mit einem Programmieragenten beitragen','Erstelle einen Fork, klone ihn und prüfe das Kanban. Befolge CONTRIBUTING.md und prüfe offene Issues und PRs. Die Veröffentlichung eines PR-Entwurfs erfordert deine Freigabe.',
    'Lies AGENTS.md und CONTRIBUTING.md. Führe npm run -s kanban -- next aus. Prüfe offene Issues und PRs, wähle eine freie Aufgabe und erstelle einen Branch von upstream main. Implementiere, prüfe, aktualisiere das Kanban und führe npm run tracker:sync, npm run verify und git diff --check aus. Melde ID, Dateien, Nachweise und Risiken. Bereite einen englischen Conventional Commit und PR-Entwurf vor. Veröffentliche nur mit meiner Freigabe.',
    'Prompt kopieren','Kopiert','Markiere den Prompt zum manuellen Kopieren.',
    'Mit dem eigenen KI-Tarif über die API beitragen','Melde dich an und öffne die LLM-Verbindung (Codex / AI). Erzeuge ein widerrufbares persönliches pg_pat_…-Token, auch für Lernende verfügbar. Übergib es über POLIGLOTTA_TOKEN in der Agentenumgebung. Nutze deinen KI-Tarif und die API-Anleitung für Aufgaben, Beiträge und Stimmen. Halte das Token geheim.',
    'Prüfe selbst Genauigkeit, Herkunft und CC BY 4.0- oder CC0 1.0-Lizenz. Vorschläge warten auf menschliche Prüfung; arbeite bei Korrekturen mit Prüfern zusammen. Eigene Beiträge dürfen nicht bewertet werden. Elo startet bei 1000 (400–2400) und passt das Stimmgewicht nach Entscheidungen an, ohne Freigabe oder Veröffentlichung zu garantieren.',
    'Startseite','Rolle beantragen / Projekt kontaktieren','Kanban','API-Anleitung'
  ],
  pt: [
    'Contribua para o Poliglotta','Ajude a criar cursos fiáveis com licenças livres.',
    'Contribua como pessoa','Estudante: estudar, reportar erros e votar. Colaborador: propor conteúdos e traduções. Professor: avaliar a qualidade pedagógica. Moderador: consultar utilizadores e atividades. Editor: rever e editar conteúdos. Administrador: gerir funções e revisões.',
    'Registe-se na página inicial. Cinco votos concordantes confirmados de forma independente dão acesso à função de colaborador. Para outras funções, contacte os responsáveis no GitHub sem divulgar dados pessoais.',
    'Contribua com um agente de programação','Crie um fork, clone-o e consulte o Kanban. Siga CONTRIBUTING.md e verifique issues e PR abertas. Publicar uma PR em rascunho requer autorização.',
    'Leia AGENTS.md e CONTRIBUTING.md. Execute npm run -s kanban -- next. Verifique issues e PR abertas, escolha uma tarefa livre e crie um branch a partir de upstream main. Implemente, verifique, atualize o Kanban e execute npm run tracker:sync, npm run verify e git diff --check. Informe ID, ficheiros, evidências e riscos. Prepare um Conventional Commit em inglês e PR em rascunho. Publique apenas com a minha autorização.',
    'Copiar prompt','Copiado','Selecione o prompt para copiar manualmente.',
    'Contribua via API com o seu plano de IA','Inicie sessão e abra a ligação LLM (Codex / AI). Crie um token pessoal pg_pat_… revogável, disponível também para estudantes. Passe-o através de POLIGLOTTA_TOKEN no ambiente do agente. Use o seu plano de IA e o guia API para tarefas, envios e votos. Mantenha o token secreto.',
    'Verifique pessoalmente exatidão, proveniência e licença CC BY 4.0 ou CC0 1.0. As propostas aguardam revisão humana; colabore nas correções. Não pode votar no próprio trabalho. Elo começa em 1000 (400–2400) e ajusta o peso dos votos após os veredictos, sem garantir aprovação ou publicação.',
    'Início','Pedir função / contactar responsáveis','Kanban','Guia API'
  ],
  nl: [
    'Bijdragen aan Poliglotta','Help betrouwbare cursussen onder vrije licenties te maken.',
    'Persoonlijk bijdragen','Student: leren, fouten melden en stemmen. Bijdrager: inhoud en vertalingen voorstellen. Docent: didactische juistheid beoordelen. Moderator: gebruikers en activiteit bekijken. Redacteur: inhoud beoordelen en bewerken. Beheerder: rollen en revisies beheren.',
    'Registreer je op de startpagina. Vijf onafhankelijk bevestigde overeenstemmende stemmen leveren de bijdragerrol op. Neem voor andere rollen contact op met de beheerders via GitHub zonder persoonsgegevens te delen.',
    'Bijdragen met een programmeeragent','Maak een fork, kloon deze en raadpleeg het Kanban. Volg CONTRIBUTING.md en controleer open issues en PR’s. Publicatie van een concept-PR vereist je toestemming.',
    'Lees AGENTS.md en CONTRIBUTING.md. Voer npm run -s kanban -- next uit. Controleer open issues en PR’s, kies een vrije taak en maak een branch vanaf upstream main. Implementeer, controleer, werk Kanban bij en voer npm run tracker:sync, npm run verify en git diff --check uit. Rapporteer ID, bestanden, bewijs en risico’s. Bereid een Engelstalige Conventional Commit en concept-PR voor. Publiceer alleen met mijn toestemming.',
    'Prompt kopiëren','Gekopieerd','Selecteer de prompt om handmatig te kopiëren.',
    'Via de API bijdragen met je eigen AI-abonnement','Log in en open de LLM-verbinding (Codex / AI). Maak een intrekbaar persoonlijk pg_pat_…-token, ook beschikbaar voor studenten. Geef het via POLIGLOTTA_TOKEN door in de agentomgeving. Gebruik je eigen AI-abonnement en de API-gids voor taken, inzendingen en stemmen. Houd het token geheim.',
    'Controleer zelf juistheid, herkomst en de CC BY 4.0- of CC0 1.0-licentie. Voorstellen wachten op menselijke beoordeling; werk samen aan correcties. Stemmen op eigen werk is verboden. Elo begint op 1000 (400–2400) en past het stemgewicht na beoordelingen aan, zonder goedkeuring of publicatie te garanderen.',
    'Startpagina','Rol aanvragen / beheerders contacteren','Kanban','API-gids'
  ],
  pl: [
    'Współtwórz Poliglotta','Pomóż tworzyć rzetelne kursy na wolnych licencjach.',
    'Współtwórz osobiście','Uczeń: nauka, zgłaszanie błędów i głosowanie. Współtwórca: proponowanie treści i tłumaczeń. Nauczyciel: ocena jakości dydaktycznej. Moderator: wgląd w użytkowników i aktywność. Redaktor: recenzja i edycja treści. Administrator: zarządzanie rolami i rewizjami.',
    'Zarejestruj się na stronie głównej. Pięć niezależnie potwierdzonych zgodnych głosów daje uczniowi rolę współtwórcy. W sprawie innych ról skontaktuj się z opiekunami na GitHub bez ujawniania danych osobowych.',
    'Współtwórz z agentem programistycznym','Utwórz fork, sklonuj go i sprawdź Kanban. Postępuj zgodnie z CONTRIBUTING.md i sprawdź otwarte zgłoszenia i PR. Publikacja roboczego PR wymaga Twojej zgody.',
    'Przeczytaj AGENTS.md i CONTRIBUTING.md. Uruchom npm run -s kanban -- next. Sprawdź otwarte zgłoszenia i PR, wybierz wolne zadanie i utwórz gałąź z upstream main. Zaimplementuj, sprawdź, zaktualizuj Kanban i uruchom npm run tracker:sync, npm run verify oraz git diff --check. Podaj ID, pliki, dowody i ryzyka. Przygotuj angielski Conventional Commit i roboczy PR. Publikuj tylko za moją zgodą.',
    'Kopiuj prompt','Skopiowano','Zaznacz prompt, aby skopiować ręcznie.',
    'Współtwórz przez API z własnym planem AI','Zaloguj się i otwórz połączenie LLM (Codex / AI). Utwórz odwoływalny osobisty token pg_pat_…, dostępny również uczniom. Przekaż go jako POLIGLOTTA_TOKEN w środowisku agenta. Korzystaj z własnego planu AI i poradnika API do zadań, zgłoszeń i głosowania. Zachowaj token w tajemnicy.',
    'Osobiście sprawdź poprawność, pochodzenie i licencję CC BY 4.0 lub CC0 1.0. Propozycje czekają na ludzką recenzję; współpracuj przy poprawkach. Głosowanie na własną pracę jest zabronione. Elo zaczyna się od 1000 (400–2400) i zmienia wagę głosów po werdyktach, bez gwarancji akceptacji lub publikacji.',
    'Strona główna','Poproś o rolę / kontakt z opiekunami','Kanban','Poradnik API'
  ],
  ru: [
    'Участвуйте в Poliglotta','Помогите создавать точные курсы со свободной лицензией.',
    'Личный вклад','Ученик: учиться, сообщать об ошибках и голосовать. Участник: предлагать материалы и переводы. Преподаватель: проверять учебное качество. Модератор: просматривать пользователей и активность. Редактор: проверять и редактировать материалы. Администратор: управлять ролями и версиями.',
    'Зарегистрируйтесь на главной странице. Пять независимо подтверждённых совпадающих голосов дают ученику роль участника. Для других ролей свяжитесь с разработчиками на GitHub без раскрытия личных данных.',
    'Вклад с агентом программирования','Создайте форк, клонируйте его и проверьте Kanban. Следуйте CONTRIBUTING.md и проверьте открытые задачи и PR. Публикация черновика PR требует вашего разрешения.',
    'Прочитай AGENTS.md и CONTRIBUTING.md. Выполни npm run -s kanban -- next. Проверь открытые задачи и PR, выбери свободную задачу и создай ветку от upstream main. Реализуй, проверь, обнови Kanban и выполни npm run tracker:sync, npm run verify и git diff --check. Укажи ID, файлы, доказательства и риски. Подготовь Conventional Commit на английском и черновик PR. Публикуй только с моего разрешения.',
    'Копировать промпт','Скопировано','Выделите промпт для копирования вручную.',
    'Вклад через API со своим тарифом ИИ','Войдите и откройте подключение LLM (Codex / AI). Создайте отзывный личный токен pg_pat_…, доступный и ученикам. Передайте его через POLIGLOTTA_TOKEN в окружении агента. Используйте свой тариф ИИ и руководство API для задач, отправки и голосования. Храните токен в тайне.',
    'Лично проверьте точность, происхождение и лицензию CC BY 4.0 или CC0 1.0. Предложения ждут проверки человеком; исправляйте их вместе с проверяющими. Голосовать за свою работу запрещено. Elo начинается с 1000 (400–2400) и меняет вес голосов после решений, не гарантируя одобрения или публикации.',
    'Главная','Запросить роль / связаться с разработчиками','Kanban','Руководство API'
  ],
  tr: [
    'Poliglotta’ya katkıda bulunun','Doğru ve açık lisanslı kursların oluşturulmasına yardım edin.',
    'Bireysel katkı','Öğrenci: öğrenir, hataları bildirir ve oy verir. Katılımcı: içerik ve çeviri önerir. Öğretmen: eğitim doğruluğunu değerlendirir. Moderatör: kullanıcıları ve faaliyetleri inceler. Editör: içeriği inceler ve düzenler. Yönetici: rolleri ve revizyonları yönetir.',
    'Ana sayfadan kaydolun. Bağımsız olarak doğrulanmış beş uyumlu oy öğrenciye katılımcı rolü kazandırır. Diğer roller için kişisel veri paylaşmadan GitHub üzerinden bakım sorumlularına ulaşın.',
    'Kodlama aracısıyla katkı','Depoyu çatallayın, kendi kopyanızı klonlayın ve Kanban’a bakın. CONTRIBUTING.md kurallarını izleyin, açık sorunları ve PR’leri kontrol edin. Taslak PR yayımlamak için izniniz gerekir.',
    'AGENTS.md ve CONTRIBUTING.md dosyalarını oku. npm run -s kanban -- next komutunu çalıştır. Açık sorunları ve PR’leri kontrol et, boş bir görev seç ve upstream main üzerinden dal aç. Uygula, doğrula, Kanban’ı güncelle; npm run tracker:sync, npm run verify ve git diff --check çalıştır. ID, dosyalar, kanıtlar ve riskleri bildir. İngilizce Conventional Commit ve taslak PR hazırla. Sadece iznimle yayımla.',
    'İstemi kopyala','Kopyalandı','Elle kopyalamak için istemi seçin.',
    'Kendi AI planınızla API üzerinden katkı','Oturum açın ve LLM bağlantısını (Codex / AI) açın. Öğrencilere de açık, iptal edilebilir kişisel pg_pat_… belirteci oluşturun. Aracının ortamına POLIGLOTTA_TOKEN olarak iletin. Kendi AI planınızı ve görevler, gönderimler, oylar için API rehberini kullanın. Belirteci gizli tutun.',
    'Doğruluğu, kaynağı ve CC BY 4.0 veya CC0 1.0 lisansını bizzat kontrol edin. Öneriler insan incelemesini bekler; düzeltmelerde işbirliği yapın. Kendi katkınıza oy vermek yasaktır. Elo 1000’den başlar (400–2400) ve kararlar sonrası oy ağırlığını ayarlar; onay veya yayın garantisi vermez.',
    'Ana sayfa','Rol iste / sorumlularla iletişim kur','Kanban','API rehberi'
  ],
  ar: [
    'ساهم في Poliglotta','ساعد في بناء دورات دقيقة ذات تراخيص مفتوحة.',
    'المساهمة الشخصية','الطالب: يتعلم ويبلغ عن الأخطاء ويصوت. المساهم: يقترح المحتوى والترجمات. المعلم: يراجع الدقة التعليمية. المشرف: يطّلع على المستخدمين والنشاط. المحرر: يراجع المحتوى ويعدّله. المسؤول: يدير الأدوار والمراجعات.',
    'سجّل من الصفحة الرئيسية. خمسة أصوات متوافقة مؤكدة بصورة مستقلة تمنح الطالب دور المساهم. لطلب أدوار أخرى تواصل مع مسؤولي المشروع عبر GitHub دون مشاركة بيانات شخصية.',
    'المساهمة باستخدام وكيل برمجة','أنشئ نسخة متفرعة من المستودع واستنسخها وراجع Kanban. اتبع CONTRIBUTING.md وتحقق من القضايا وطلبات الدمج المفتوحة. نشر مسودة طلب دمج يتطلب إذنك.',
    'اقرأ AGENTS.md و CONTRIBUTING.md. شغّل npm run -s kanban -- next. تحقق من القضايا وطلبات الدمج المفتوحة واختر مهمة متاحة وأنشئ فرعاً من upstream main. نفّذ وتحقق وحدّث Kanban وشغّل npm run tracker:sync و npm run verify و git diff --check. أبلغ عن المعرّف والملفات والأدلة والمخاطر. جهّز Conventional Commit بالإنجليزية ومسودة طلب دمج. لا تنشر إلا بإذني.',
    'نسخ الطلب','تم النسخ','حدد الطلب لنسخه يدوياً.',
    'المساهمة عبر API بخطة الذكاء الاصطناعي الخاصة بك','سجّل الدخول وافتح قسم ربط LLM (Codex / AI). أنشئ رمزاً شخصياً قابلاً للإلغاء pg_pat_… متاحاً للطلاب أيضاً. مرره عبر POLIGLOTTA_TOKEN في بيئة الوكيل. استخدم خطتك الخاصة ودليل API للمهام والإرسال والتصويت. حافظ على سرية الرمز.',
    'تحقق شخصياً من الدقة والمصدر وترخيص CC BY 4.0 أو CC0 1.0. تبقى المقترحات بانتظار المراجعة البشرية؛ تعاون مع المراجعين للتصحيح. يمنع التصويت للعمل الخاص بك. يبدأ Elo من 1000 (400–2400) ويعدل وزن الأصوات بعد القرارات دون ضمان الموافقة أو النشر.',
    'الصفحة الرئيسية','طلب دور / التواصل مع مسؤولي المشروع','Kanban','دليل API'
  ],
  hi: [
    'Poliglotta में योगदान दें','सटीक और मुक्त लाइसेंस वाले पाठ्यक्रम बनाने में मदद करें।',
    'व्यक्तिगत योगदान','विद्यार्थी: सीखना, त्रुटियाँ बताना और मतदान करना। योगदानकर्ता: सामग्री और अनुवाद सुझाना। शिक्षक: शैक्षिक गुणवत्ता जाँचना। मॉडरेटर: उपयोगकर्ताओं और गतिविधि की समीक्षा करना। संपादक: सामग्री की समीक्षा और संपादन। प्रशासक: भूमिकाएँ और संशोधन सँभालना।',
    'मुखपृष्ठ से पंजीकरण करें। स्वतंत्र रूप से पुष्टि किए गए पाँच सहमत मत विद्यार्थी को योगदानकर्ता की भूमिका दिलाते हैं। अन्य भूमिकाओं के लिए निजी जानकारी साझा किए बिना GitHub पर अनुरक्षकों से संपर्क करें।',
    'कोडिंग एजेंट से योगदान','रिपॉज़िटरी का फोर्क बनाएं, उसे क्लोन करें और Kanban देखें। CONTRIBUTING.md का पालन करें और खुले मुद्दे व PR जाँचें। ड्राफ्ट PR प्रकाशित करने के लिए आपकी अनुमति आवश्यक है।',
    'AGENTS.md और CONTRIBUTING.md पढ़ो। npm run -s kanban -- next चलाओ। खुले मुद्दे और PR जाँचकर खाली कार्य चुनो और upstream main से ब्रांच बनाओ। लागू करो, जाँचो, Kanban अपडेट करो और npm run tracker:sync, npm run verify, git diff --check चलाओ। ID, फ़ाइलें, प्रमाण और जोखिम बताओ। अंग्रेज़ी Conventional Commit और ड्राफ्ट PR तैयार करो। केवल मेरी अनुमति से प्रकाशित करो।',
    'प्रॉम्प्ट कॉपी करें','कॉपी हो गया','मैन्युअल कॉपी के लिए प्रॉम्प्ट चुनें।',
    'अपने AI प्लान के साथ API से योगदान','साइन इन करें और LLM कनेक्शन (Codex / AI) खोलें। छात्रों के लिए भी उपलब्ध, रद्द करने योग्य व्यक्तिगत pg_pat_… टोकन बनाएँ। एजेंट के परिवेश में POLIGLOTTA_TOKEN से दें। अपना AI प्लान और कार्य, सबमिशन व वोट के लिए API गाइड उपयोग करें। टोकन निजी रखें।',
    'सटीकता, स्रोत और CC BY 4.0 या CC0 1.0 लाइसेंस स्वयं जाँचें। प्रस्ताव मानवीय समीक्षा की प्रतीक्षा करते हैं; सुधार के लिए समीक्षकों के साथ काम करें। अपने काम पर मतदान वर्जित है। Elo 1000 से शुरू होता है (400–2400) और निर्णयों के बाद मत का भार समायोजित करता है; स्वीकृति या प्रकाशन की गारंटी नहीं देता।',
    'मुखपृष्ठ','भूमिका माँगें / अनुरक्षक से संपर्क','Kanban','API गाइड'
  ],
  ja: [
    'Poliglotta に貢献する','正確でオープンなライセンスのコース作りに参加しましょう。',
    '個人として貢献','学習者：学習、誤りの報告、投票。貢献者：教材や翻訳の提案。教師：教育的な正確さの審査。モデレーター：ユーザーと活動の閲覧。編集者：教材の審査と編集。管理者：役割と変更履歴の管理。',
    'ホームページから登録します。独立した確認で一致した投票が5回あると、学習者は貢献者の役割を得られます。他の役割については個人情報を公開せずに GitHub で管理者に相談してください。',
    'コーディングエージェントで貢献','リポジトリをフォークしてクローンし、Kanban を確認します。CONTRIBUTING.md に従い、公開中の Issue と PR を確認してください。ドラフト PR の公開にはあなたの許可が必要です。',
    'AGENTS.md と CONTRIBUTING.md を読み、npm run -s kanban -- next を実行。未解決の Issue と PR を確認し、未着手タスクを選び upstream main からブランチを作成。実装と検証を行い、Kanban を更新し npm run tracker:sync、npm run verify、git diff --check を実行。ID、ファイル、検証結果、リスクを報告し、英語の Conventional Commit とドラフト PR を準備。公開は私の許可がある場合のみ行う。',
    'プロンプトをコピー','コピーしました','手動でコピーするにはプロンプトを選択してください。',
    '自分の AI プランで API に貢献','ログインし LLM 接続（Codex / AI）を開きます。学習者も利用できる取消可能な個人トークン pg_pat_… を生成し、エージェントの環境変数 POLIGLOTTA_TOKEN に渡します。自分の AI プランを使い、タスク・投稿・投票は API ガイドを参照してください。トークンは秘密にしてください。',
    '正確さ、出典、CC BY 4.0 または CC0 1.0 ライセンスを自分で確認します。提案は人による審査を待ち、審査者と協力して修正します。自己投票は禁止です。Elo は1000から開始（400–2400）し、判定後に投票の重みを調整します。承認や公開を保証しません。',
    'ホーム','役割を申請 / 管理者に連絡','Kanban','API ガイド'
  ],
  ko: [
    'Poliglotta에 기여하기','정확하고 공개 라이선스가 적용된 강좌를 함께 만드세요.',
    '개인으로 기여하기','학생: 학습, 오류 신고, 투표. 기여자: 콘텐츠 및 번역 제안. 교사: 교육적 정확성 검토. 중재자: 사용자 및 활동 조회. 편집자: 콘텐츠 검토 및 수정. 관리자: 역할 및 변경 이력 관리.',
    '홈페이지에서 가입하세요. 독립적으로 확인된 일치 투표 5회로 학생은 기여자 역할을 얻습니다. 다른 역할을 요청하려면 개인정보 공개 없이 GitHub에서 유지보수 담당자에게 문의하세요.',
    '코딩 에이전트와 기여','저장소를 포크하고 복제하여 Kanban을 확인하세요. CONTRIBUTING.md를 따르고 열린 이슈 및 PR을 확인하세요. 초안 PR 게시에는 본인의 허가가 필요합니다.',
    'AGENTS.md 및 CONTRIBUTING.md를 읽고 npm run -s kanban -- next를 실행해. 열린 이슈와 PR을 확인해 미할당 작업을 선택하고 upstream main에서 브랜치를 만들어. 구현하고 검증하고 Kanban을 갱신한 뒤 npm run tracker:sync, npm run verify, git diff --check를 실행해. 작업 ID, 파일, 증거 및 위험을 보고해. 영어 Conventional Commit과 초안 PR을 준비해. 내 허가가 있을 때만 게시해.',
    '프롬프트 복사','복사됨','직접 복사하려면 프롬프트를 선택하세요.',
    '자신의 AI 요금제로 API에 기여','로그인 후 LLM 연결(Codex / AI)을 여세요. 학생도 사용 가능한 철회 가능한 개인 토큰 pg_pat_…을 생성하세요. 에이전트 환경에 POLIGLOTTA_TOKEN으로 전달하세요. 자신의 AI 요금제를 사용하고 작업, 제출, 투표는 API 가이드를 참조하세요. 토큰은 비밀로 유지하세요.',
    '정확성, 출처 및 CC BY 4.0 또는 CC0 1.0 라이선스를 직접 확인하세요. 제안은 인간의 검토를 기다리며 검토자와 함께 수정합니다. 자기 투표는 금지됩니다. Elo는 1000에서 시작(400–2400)하여 판정 후 투표 가중치를 조정하며 승인 또는 게시를 보장하지 않습니다.',
    '홈','역할 요청 / 담당자 문의','Kanban','API 가이드'
  ],
  zh: [
    '为 Poliglotta 作贡献','共同建设准确、采用开放许可证的课程。',
    '以个人身份贡献','学生：学习、报告错误和投票。贡献者：提出内容和翻译。教师：审核教学准确性。版主：查看用户和活动。编辑：审核和修改内容。管理员：管理角色和修订记录。',
    '从首页注册。五次经独立确认的一致投票可使学生获得贡献者角色。如需申请其他角色，请在 GitHub 上联系维护者，勿公开个人信息。',
    '使用编程代理贡献','派生仓库并克隆自己的副本，查看 Kanban。遵守 CONTRIBUTING.md 并检查开放的议题和 PR。发布 PR 草稿需要你的授权。',
    '阅读 AGENTS.md 和 CONTRIBUTING.md。运行 npm run -s kanban -- next。检查开放的议题和 PR，选择一个无人认领的任务，从 upstream main 创建分支。实现并验证，更新 Kanban，运行 npm run tracker:sync、npm run verify 和 git diff --check。报告任务 ID、文件、证据和风险。准备英文 Conventional Commit 和 PR 草稿。只有得到我的授权才可发布。',
    '复制提示词','已复制','选择提示词以手动复制。',
    '使用自己的 AI 套餐通过 API 贡献','登录并打开 LLM 连接（Codex / AI）。生成可撤销的个人 pg_pat_… 令牌，学生也可使用。通过代理环境变量 POLIGLOTTA_TOKEN 提供令牌。使用自己的 AI 套餐，并查阅 API 指南了解任务、提交和投票。令牌请保密。',
    '亲自核查准确性、来源及 CC BY 4.0 或 CC0 1.0 许可证。提案等待人工审核，请与审核者合作修正。禁止为自己的贡献投票。Elo 从 1000 开始（400–2400），在裁决后调整投票权重，不保证批准或发布。',
    '首页','申请角色 / 联系维护者','Kanban','API 指南'
  ],
}

const css = `
.contribute-intro { margin-block: 1.3rem 2rem; }
.contribute-intro h1 { font: normal clamp(2rem,4vw,3rem)/1.15 var(--font-serif); margin: 0 0 .5rem; }
.contribute-card { background:var(--card); border:1px solid var(--rule); border-radius:.85rem; padding:clamp(1rem,3vw,1.5rem); margin-block:1rem; overflow-wrap:anywhere; }
.contribute-card h2 { font:normal 1.5rem/1.3 var(--font-serif); margin:0 0 .75rem; }
.contribute-card p { color:var(--muted); line-height:1.55; }
.contribute-actions { display:flex; flex-wrap:wrap; gap:.65rem; margin-block:1rem 0; }
.contribute-actions a, .contribute-card button { padding:.55rem .85rem; border:1px solid var(--rule); border-radius:.5rem; background:var(--surface); color:var(--ink); font:600 .9rem/1.3 var(--font-sans); text-decoration:none; }
.contribute-actions a:hover, .contribute-card button:hover { color:var(--accent); border-color:var(--accent); }
.contribute-card pre { border:1px solid var(--rule); padding:1rem; border-radius:.5rem; background:var(--surface); white-space:pre-wrap; overflow-wrap:anywhere; font:.9rem/1.6 var(--font-mono); }
.contribute-copy-status { margin-inline-start:.5rem; color:var(--muted); }
`

export async function exportContribute(root = '.') {
  const baseDir = resolve(root)
  const outDir = join(baseDir, 'dist', 'contribute')
  await mkdir(outDir, { recursive: true })
  const label = i => `<span data-contribute="${i}">${escapeHtml(contributeCopy.it[i])}</span>`
  const bodyHtml = `
    <section class="contribute-intro" data-localized-page>
      <h1>${label(0)}</h1><p>${label(1)}</p>
    </section>
    <section class="contribute-card">
      <h2>${label(2)}</h2><p>${label(3)}</p><p>${label(4)}</p>
      <div class="contribute-actions">
        <a href="../index.html">${label(14)}</a>
        <a href="https://github.com/vesta-learning/poliglotta/issues">${label(15)}</a>
      </div>
    </section>
    <section class="contribute-card">
      <h2>${label(5)}</h2><p>${label(6)}</p>
      <pre id="contribute-prompt" dir="auto">${label(7)}</pre>
      <button type="button" id="contribute-copy">${label(8)}</button><span class="contribute-copy-status" id="contribute-copy-status" role="status"></span>
      <div class="contribute-actions">
        <a href="https://github.com/vesta-learning/poliglotta/fork">GitHub · Fork</a>
        <a href="https://github.com/vesta-learning/poliglotta/blob/main/CONTRIBUTING.md">CONTRIBUTING.md</a>
        <a href="../roadmap/index.html">${label(16)}</a>
      </div>
    </section>
    <section class="contribute-card">
      <h2>${label(11)}</h2><p>${label(12)}</p>
      <pre dir="ltr"><code>POLIGLOTTA_TOKEN · contrib:read · contrib:write · votes:write
GET  <a href="https://staff.poliglotta.org/api/contrib/guide">https://staff.poliglotta.org/api/contrib/guide</a>
GET  /api/contrib/tasks?course=en&amp;locale=it
POST /api/contrib/submit
GET  /api/contrib/submissions?mine=1</code></pre>
      <p>${label(13)}</p>
      <div class="contribute-actions">
        <a href="../api/index.html">${label(17)}</a>
        <a href="../llms.txt">llms.txt</a>
      </div>
    </section>`
  const extraScript = `(function () {
    const copy = ${JSON.stringify(contributeCopy)}
    let locale = 'it'
    const status = document.getElementById('contribute-copy-status')
    window.addEventListener('poliglotta:language', function (event) {
      locale = event.detail
      document.querySelectorAll('[data-contribute]').forEach(function (element) {
        element.textContent = copy[locale][Number(element.dataset.contribute)]
      })
      document.querySelector('.crumb-current').textContent = copy[locale][0]
      document.title = 'Poliglotta · ' + copy[locale][0]
      status.textContent = ''
    })
    document.getElementById('contribute-copy').addEventListener('click', async function () {
      const prompt = document.getElementById('contribute-prompt')
      try {
        await navigator.clipboard.writeText(prompt.textContent)
        status.textContent = copy[locale][9]
      } catch {
        const range = document.createRange()
        range.selectNodeContents(prompt)
        const selection = window.getSelection()
        selection.removeAllRanges()
        selection.addRange(range)
        status.textContent = copy[locale][10]
      }
    })
  })()`
  const html = await renderStaticPage({
    baseDir,
    title: 'Poliglotta · Contribuisci',
    crumb: contributeCopy.it[0],
    pageCss: css,
    bodyHtml,
    extraScript,
  })
  await writeFile(join(outDir, 'index.html'), html)
}
