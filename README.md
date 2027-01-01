# web-ui

android-ui:s utseende för Kodhästs webbappar (Husjakt först, sedan Veckans mat): samma kort, rader,
knappar och de andra delarna som i Android-apparna, som ren CSS. Bara färger och typsnitt skiljer
mellan apparna; formerna och måtten är desamma överallt.

**Version:** 1.13.1 (tagg `v1.13.1`) ·
tal ur android-ui 3.2.2 · planen: [Kodhast/android-ui#93](https://github.com/Kodhast/android-ui/issues/93).

**Facit är android-ui:s komponenter och Roborazzi-bilder**, inte en mockup. Galleriet här speglar
android-ui:s `ComponentGallery`, och skärmdumparna i [`screenshots/`](screenshots) har samma namn som
Roborazzi-bilderna i `android-ui/ui-components/src/test/screenshots`.

## Lager

| Lager | Fil | Vad |
|---|---|---|
| 1. Tal | `src/tokens.css` | Hörn, avstånd, ikonstorlekar, spår, tryckskalning, sidhuvudets höjder och pluppens gröna (bibliotekets enda färg) – genererad ur `tokens.json`, som är android-ui:s fil (ett test där håller den sann mot temat). |
| 2. Utseende | `src/kh.css` | Klasserna `kh-*` nedan. Ingen shadow DOM: appen når allt. Ingen färg står i filen. |
| 3. Beteende | `src/kh.js` | Sidhuvudet som krymper, flikraden med huvudknappens meny (rullgardin eller FAB-meny), prickarna, dra-ned, segmentvalet, tidsväljarens rullhjul, stegaren och kontomenyn (med frågan efter en ny version) som egna element utan shadow DOM. Ett skript utan beroenden och utan export. |
| 4. Appen | appens egen CSS | Färgerna, typsnitten, textstorlekarna och djupets färger – motsvarar `AppTheme`. |

Inga beroenden och inget byggsteg: två CSS-filer och ett skript.

**Webbläsare:** Chrome på dator och Chrome på Android. Andra webbläsare provas inte.

## Använda

**Utan byggsteg (Husjakt):** lägg en låst kopia av `src/tokens.css`, `src/kh.css` och `src/kh.js` från en tagg i appen
(t.ex. `public/vendor/web-ui/`) och länka stilfilerna före appens egen:

```html
<link rel="stylesheet" href="/vendor/web-ui/tokens.css">
<link rel="stylesheet" href="/vendor/web-ui/kh.css">
<link rel="stylesheet" href="/app/tema.css"> <!-- appens färger och typsnitt -->
<script src="/vendor/web-ui/kh.js" defer></script> <!-- defer: elementen behöver sina barn -->
```

**Via npm (Veckans mat):** `npm install github:Kodhast/web-ui#v<version>` och sedan
`import '@kodhast/web-ui/tokens.css'; import '@kodhast/web-ui/kh.css'; import '@kodhast/web-ui/kh.js';`.
Paketet publiceras inte till ett register; taggen `v<version>` är versionen.

**Prov för en primär handling (D-3):** `src/prov.js` (`@kodhast/web-ui/prov.js`) är för appens Playwright-prov, inte för
appen: `await assertSinglePrimaryAction(page)` fäller provet om mer än en fylld knapp (`kh-btn--primary`,
`kh-btn--destructive`) eller flikradens huvudknapp syns samtidigt i samma fönster (sidan, en öppen dialog eller popover
räknas för sig), som `assertSinglePrimaryAction()` i android-ui:s `ui-testing`.

**Ikonerna:** `icons.svg` (`@kodhast/web-ui/icons.svg`) är android-ui:s ikoner, samma Lucide-uppsättning som Android-apparna
(`R.drawable.ic_<namn>`), som en sprite med en `<symbol>` per ikon; id:t är android-ui:s namn med `-` i stället för `_`
(`arrow-back`, `star-filled`). Lägg filen bredvid de andra och peka på en symbol – den tar textens färg och `kh-icon`:s storlek:

```html
<svg class="kh-icon" aria-hidden="true"><use href="/vendor/web-ui/icons.svg#check"/></svg>
```

Filen måste komma från samma ursprung som sidan (Chrome hämtar inte `<use>` från en annan värd eller från `file://`).
Alla ikoner med namn: galleriets `Webb_ikoner`. En ikon som bara hör till en apps domän stannar i appen.

## Appen sätter

Sätt variablerna på `:root` (textstilarnas standardvärden räknas ut där). Färgerna har inga
standardvärden – en app som saknar en färg ser det direkt. Galleriets testtema
[`gallery/theme-test.css`](gallery/theme-test.css) är ett fullständigt exempel, ljust och mörkt.

| Variabel | Motsvarar i android-ui |
|---|---|
| `--kh-primary`, `--kh-on-primary`, `--kh-primary-container`, `--kh-on-primary-container` | `colorScheme.primary` … |
| `--kh-secondary`, `--kh-on-secondary`, `--kh-tertiary`, `--kh-on-tertiary` | huvudknappen i flikraden (`ActionColor`), märket på en flik |
| `--kh-secondary-container`, `--kh-on-secondary-container` | den tonade knappen |
| `--kh-background`, `--kh-on-background`, `--kh-on-surface`, `--kh-surface-variant`, `--kh-on-surface-variant` | sidan, text, dämpad text |
| `--kh-outline`, `--kh-outline-variant` | linjer och kanter |
| `--kh-error`, `--kh-on-error`, `--kh-error-container`, `--kh-on-error-container` | fel och radering |
| `--kh-inverse-surface`, `--kh-inverse-on-surface`, `--kh-inverse-primary` | meddelandet |
| `--kh-scrim` | bakom dialog och ark |
| `--kh-blur` (standard `1`; `0` = av) | `AppTheme(blur = AppBlur())` / `blur = null`: oskärpan bakom dialog och ark och under sidhuvudet |
| `--kh-card`, `--kh-row-tint` | `ExtendedColors.card`, `.rowTint` |
| `--kh-toolbar`, `--kh-on-toolbar` | `ExtendedColors.toolbar`, `.onToolbar` (flikraden) |
| `--kh-surface-container-high` (valfri, standard `--kh-card`) | dra-ned-prickarnas behållare |
| `--kh-vote-up`, `--kh-vote-up-container`, `--kh-vote-neutral`, `--kh-vote-neutral-container`, `--kh-vote-down`, `--kh-vote-down-container` (valfria) | `VoteColors` – röstknappens ansikte och platta; standard positiv `--kh-on-primary-container` på `--kh-primary-container`, mitten `--kh-on-surface-variant` på `--kh-outline-variant` (neutral grå), negativ `--kh-on-error-container` på `--kh-error-container` |
| `--kh-font-body`, `--kh-font-heading` | appens typsnitt |
| `--kh-type-screen-title`, `-big-number`, `-headline`, `-section-title`, `-quantity`, `-item-title`, `-item-subtitle`, `-body`, `-body-medium`, `-pill`, `-caption`, `-button`, `-time-wheel` | `AppTypography` (`-time-wheel`: tidsväljarens tal i mitten, `AppTypography.timeWheelSelected`; grannarna 32/45 av det) (som `font`-förkortning; standard Material 3:s typskala) |
| `--kh-tracking-screen-title`, `--kh-tracking-caption` | stilarnas teckenavstånd |
| `--kh-depth-highlight`, `-sheen`, `-shadow`, `-card-edge`, `-card-shadow`, `-card-sheen` (valfri), `-header-shadow` (valfri, standard `-card-shadow`) | `AppDepth` – gäller inom klassen `kh-depth` |
| `--kh-card-padding`, `--kh-card-gap`, `--kh-card-border` | `AppCardStyle` (standard ReseApoteket och Dagboken) |
| `--kh-button-height` | `AppButtonStyle.minHeight` (56; Fonder 40) |
| `--kh-row-text-gap` | `LocalItemRowTextGap` (2; Dagboken 4) |
| `--kh-foldout-surface` (valfri, standard `--kh-row-tint`) | ytan under en utfälld `kh-foldout` (Husjakt: `--kh-surface-variant` i mörkt läge) |

**Toner** (`Tone`): appen skriver en klass per ton som sätter `--kh-tone-container` och
`--kh-tone-content`, t.ex. `.ton-gron { --kh-tone-container: …; --kh-tone-content: …; }`, och sätter den
på elementet (`kh-pill`, `kh-notice`, `kh-card--tone`). Tonen ärvs inte: en pill i ett grönt kort är
primärtonad tills den själv får en ton, som i Android.

**Djup:** klassen `kh-depth` på ett yttre element (oftast `body`) ger ljuskant, skimmer och tonad skugga
på knappar och valda chip och segment, skugga och hårfin kant på kort, och att det man trycker på krymper
till `--kh-depth-pressed-scale`. Utan `kh-depth` är allt platt, som `AppTheme(depth = null)`.

## Delarna

Varje del finns i galleriet med skärmdump ljust och mörkt och ett beteendeprov i `test/`.

| Klass | android-ui | Lägen |
|---|---|---|
| `kh-card` | `AppCard` | `--tone` (+ en tonklass), klickbar som `a`/`button` eller `--clickable`; rader, svep och utfällningar i kortet får `--kh-radius-row` = kortets radie minus `--kh-card-padding` (samma centrum, `InsideCard`) |
| `kh-cards` | ramarnas avstånd mellan kort | kort under varandra med 16 emellan (D-1) |
| `kh-row` med `__leading`, `__text`, `__title`, `__subtitle`, `__trailing`, `__highlight` | `ItemRow` | `--tinted`, `--done`, `--inactive`, `--accent` (`style="--kh-accent: …"`), klickbar som `a`/`button` eller `--clickable` |
| `<input type="checkbox" class="kh-check">` | `MorphingCheck` | 40 stort; ringen fjädrar till en fylld kaka med bock. Med `kh-depth` skugga, skimmer och nedtryckt krympning. |
| `<label class="kh-row kh-check-row">` med `kh-check` i `__leading` | `CheckRow` | Hela raden kryssar; ikryssad är den klar (överstruken) och tonad. `--plain` behåller raden (kryss = ta med). Egen öppna-yta: krysset med `aria-label` i en vanlig `kh-row`. |
| `<input type="checkbox" role="switch" class="kh-switch">` | `SwitchControl` | Material 3:s växel 52 × 32; `disabled` i de inaktiva färgerna. Med `kh-depth` sänkt spår och lyft knopp. |
| `<label class="kh-row kh-switch-row">` med `kh-switch` sist | `SwitchRow` | Hela raden växlar; `--inactive` tonar ned texten men inte växeln. En ikon först (`kh-switch-row__icon` i `__leading`, t.ex. `#bell`) är i primärfärgen när växeln är på och ringer en gång när den slås på (`SwitchRow(icon)`). |
| `kh-chevron` | pilen i `ItemRow(navigates)` och `NoticeBanner` | – |
| `kh-favorite` (en `kh-icon-btn` med `aria-pressed` och `#star`/`#star-filled` ur `icons.svg`) | `FavoriteStar` | `kh.js` växlar `aria-pressed` och ikonen, och meddelar `kh-favorite` (`detail.favorite`); blir den favorit studsar stjärnan en gång |
| `kh-vote` (en `kh-icon-btn` med `popovertarget`, `data-vote` = `""`/`up`/`neutral`/`down` och `#vote-none`/`-up`/`-neutral`/`-down` ur `icons.svg`) och dess meny `kh-menu kh-menu--icons` med tre `kh-icon-btn kh-vote__choice` (`role="menuitemradio"`, `data-vote`, `aria-label` = appens ord) | `VoteButton` | Utan röst Kodhästs två prickar i primärfärgen, annars ansiktet (36) på en platta (20 av 24, hörn `--kh-radius-vote-tile`) i röstens färger. Ett tryck öppnar menyn; `kh.js` sätter `data-vote` och ikonen, stänger och meddelar `kh-vote` (`detail.vote`: `up`/`neutral`/`down`, `null` vid tryck på den valda, som har en ring); tryck utanför stänger utan händelse. Ögonen hoppar en gång vid en ny röst. Flera knappar kan dela en meny. |
| `kh-vote-mark` (`<span role="img" data-vote="…" aria-label="…">` med ikonen) | `VoteMark` | Bara ansiktet (20) på sin platta, för listor |
| `kh-divider` | `AppDivider` | – |
| `kh-foldout` med `__header` (en `button.kh-row` med `aria-expanded`), `__chevron`, `__content` | `Foldout` | Utfälld (`aria-expanded="true"`) ligger rubrik och innehåll på `--kh-foldout-surface` med radens hörn, chevronen vänds; innehållet visas bara när det står (eller utan `hidden`). Appen växlar `aria-expanded`. |
| `kh-foldout__actions` sist i `__content`, med `kh-btn--destructive-text` sist | `Foldout(actions, delete)` | Radens knappar; Radera i felfärgen sist, som frågar i `kh-dialog` (android-ui #118). |
| `kh-btn` | `AppButton` | Standard tonad (`Secondary`, 2.0.0); `--primary` är den fyllda för vyns primära handling, högst en per vy (D-3). `--secondary` (samma som standard), `--outlined`, `--text`, `--destructive`, `--destructive-text` (Radera sist bland en rads knappar), `--compact`, `--block`, `disabled`, `aria-busy="true"` (arbetar: behåller färgen) |
| `kh-icon-btn` | `AppIconButton` | `--tonal` (platta i `secondary-container`), en tonklass (den tonade: platta och ikon; den vanliga: ikonen), `disabled`; 48 i tryckyta och form, ikonen 24, alltid `aria-label` |
| `kh-chips` + `kh-chip` med `__label`, `__value`, `__pending` | `AppFilterChip`, `ChipRow` | `aria-pressed`/`aria-checked` (bocken ritas av biblioteket), `--emphasized`, `--pending`, `disabled` |
| `kh-segmented` | `AppSegmentedChoice` | barnen med `aria-checked`/`aria-pressed`/`aria-selected` |
| `kh-pills` + `kh-pill` | `InfoPill` | en tonklass, klickbar som `button` (48 i tryckyta), `--square` |
| `kh-steps` + `kh-steps__step` | – (ingen motsvarighet i android-ui, godkänd avvikelse) | stegrad för en guide: `--done` (appens ton eller `--kh-secondary-container`), `aria-current="step"` (aktivt, primärfärgen), annars kommande; stegen delar på bredden, texten kortas med ellips (fyra steg ryms på 320) |
| `kh-notice` med `__text`, `__title`, `__detail` | `NoticeBanner` | en tonklass, klickbar som `a`/`button` |
| `kh-field-group`, `kh-field` med `__input`, `__label`, `__suffix`, `kh-field__support` | `AppTextField` | `aria-invalid="true"`, `--error` på texten under, `disabled`, `textarea`; ikon sist som `svg` (`trailingIcon`), eller som `kh-icon-btn` med `aria-label` när den gör något (ikonen 12 från kanten) |
| `kh-dialog` med `__title`, `__text`, `__actions` | `ConfirmDialog` | `<dialog>` med `showModal()` |
| `kh-sheet` med `__title`, `__subtitle`, `__footer` | `AppBottomSheet` | `<dialog>` med `showModal()` |
| `kh-snackbar-host` + `kh-snackbar` med `__text`, `__action` och valfritt `__icon` | `AppSnackbarHost` | står ovanför `kh-toolbar--fixed` när sidan har en. `<svg class="kh-snackbar__icon">` först ger en ikon (24, `--kh-inverse-primary`), t.ex. en timer; utan ikon som förut (bara webben, Kodhast/android-ui#144) |
| `kh-empty` med `__message`, `__tile`, `__texts`, `__title`, `__text`, `__actions`, `__note` | `EmptyState` | `--error`, `--compact`, `--fullscreen` |
| `kh-avatar` med `__circle` | `AccountAvatar` | `--online` och `--offline` (inloggad: grön plupp i samma gröna i alla appar, `--kh-color-online-light`/`-dark` ur tokens.json, efter appens `color-scheme`, eller grå ihålig ring i `--kh-outline` utan anslutning; utloggad ingen av dem), klickbar som `button` |
| `icons.svg` med `<use href="…#<namn>">` i en `svg.kh-icon` | `R.drawable.ic_*`, `IconCatalog` | 71 ikoner ur Lucide, streck i textens färg; `star-filled` fylld |
| `<kh-account-menu app="…">` i `kh-header__trailing` | `AccountMenuAvatar`, `AccountMenu`, `UpdateChecker` | Avataren och menyn under den, ritade ur attributen i android-ui:s fasta ordning (#102, variant B), så att varje app har samma första nivå: kontoraden (avatar, namn, e-post) och linje · Inställningar › · Komponentgalleri › (bara med `gallery-href`/`gallery`, debug) · appens egna rader ur `extra` (JSON `[{label, href, icon}]`, bara godkända undantag: Husjakts Status) · Om *app* › med "Ny version X finns" under när `update` är satt · linje · **Logga ut**, som frågar "Logga ut?" i en `kh-dialog` (som `SignOutConfirm`; egen text med `sign-out-text`), `no-settings`/`no-about` tar bort raden Inställningar/Om (bara kodhast.com, som inte är en app), eller **Logga in med Google** (bara med `sign-in-href`/`sign-in`, undertext `sign-in-note`). Inloggad = `name` eller `email` satt: två initialer ("Anna Berg" → "AB"), `photo` (Googles bild) ovanpå, plupp efter `online` (`true` grön, `false` grå ring); utloggad personikonen utan plupp. Raderna är länkar med `settings-href`, `about-href`, `gallery-href`, `sign-in-href`, `sign-out-href` (Access); utan href meddelar de `kh-account` (`detail.action`: `settings`, `about`, `gallery`, `sign-in`, `sign-out` efter frågan). **Ny version:** med `version` (den som körs) och `version-url` (appens `version.json`, `{"version":"0.20.0"}`) frågar menyn när sidan visas och tas fram igen, högst en gång i timmen per adress (`cache: no-store`, fel = ingen); en nyare version sätter `update`, pricken `data-update` på sidhuvudets `kh-header__version` och meddelar `kh-update` (`detail.version`) en gång per version, för appens snackbar "Ny version X finns · Ladda om" och raden i Om. Ikonerna är bibliotekets (mask i textens färg). |
| `kh-text-*`, `kh-icon`, `kh-icon--*`, `kh-app`, `kh-inactive` | `AppTypography`, `IconSize`, `INACTIVE_ALPHA` | – |
| `kh-menu` med `__item` (`<div popover>`) | `AppMenuPopup` | `__item--destructive`, ikon som `svg`; `__text` med `__supporting` (undertext), `kh-chevron` sist (raden öppnar en vy), `kh-divider` mellan grupper och en `kh-row` överst som rubrik. En knapp med `popovertarget` öppnar den förankrad under sig, linjerad med högerkanten (ovanför när det inte ryms), och den tonar in och växer från 0,9 ut från knappen (`AppMenu`); `kh.js` förankrar vid trycket, sätter `aria-expanded` och stänger menyn vid ett val. En app som själv anropar `togglePopover()` (t.ex. en knapp i en länk, med `preventDefault`) får samma förankring. |
| Skärmbyte `kh-forward`/`kh-back` (view transition-typer) | `AppTransitions` | Appen byter vy i `document.startViewTransition({ update, types: ['kh-forward'] })` när en undervy öppnas (Inställningar, Om) och `kh-back` när man går tillbaka (pilen och webbläsarens bakåt): den nya vyn glider in en fjärdedel av bredden och tonas fram, den gamla glider undan och tonas bort. Utan stöd eller med `prefers-reduced-motion` byts vyn direkt. |
| `kh-grid` | – (bara webben) | Kort i rutnät: en spalt under 600 (Material 3:s kompakta fönster), annars så många spalter om minst `--kh-grid-min` (300) som ryms |
| `kh-frame` | – (bara webben) | Appen i ett kort på bred skärm: på appens yttersta element under `<body>`. Från 840 (Material 3:s `expanded`) ett kort `--kh-frame-max` (600) brett, `--kh-frame-margin` (32) från fönstrets kanter, hörn `--kh-frame-radius` (16) och skugga `--kh-frame-shadow` mot `--kh-frame-backdrop` (temats bakgrund mot slöjans färg, 7 % ljust och 45 % mörkt). Kortet rullar själv, så sidhuvudet krymper med det, och håller `kh-toolbar--fixed`, meddelandena och appens fasta delar inom sig; dialoger, ark och menyer täcker fönstret som förut. Under 840 ingenting |
| `kh-page` | – (bara webben) | Innehållets marginal: `--kh-space-l`, eller mer när fönstret är bredare än `--kh-page-max` |
| `kh-period` | – (bara webben) | Periodväljare: `__prev` och `__next` (`kh-icon-btn` med pilar) och mellan dem `__label`, en knapp med kalenderikon och texten i en `<span>`, i radtonens spår. Texten avkortas på en rad. Appen äger datumet och vad etiketten öppnar |
| `kh-reorder` | – (bara webben) | Dra för att ändra ordning: listan (`<ul class="kh-reorder">` med `kh-row`), handtaget `kh-reorder__handle` (en `kh-icon-btn` med sex prickar, sist i raden), raden som dras `[data-dragging]` (en streckad plats i `--kh-outline-variant`), linjen där den hamnar `kh-reorder__indicator[data-drop-target]` och den lyfta raden `kh-reorder__preview`. Beteendet ägs av appen eller web-ui-react (React Aria), inte av `kh.js` |

Med `kh.js` (egna element, inga shadow DOM):

| Element | android-ui | Hur |
|---|---|---|
| `<kh-dots>` | `BrandDots` (`AppBrandStyle.dotLoading`, `headerDots`) | `bouncing` hoppar (stilla utan animeringar); `--kh-dots-size` är diametern, `color` färgen. I `kh-btn` med `aria-busy` (knappen som arbetar), i `kh-loading` (`AppLoading`) och före rubriken i sidhuvudet (synkar med `bouncing`). |
| `kh-topbar` med `__title` (`<kh-dots>` + `<span>`), `__actions` | `AppTopBar(size = Small)` | Underskärmens rad: 64 hög och fast överst; tillbakapilen är en `kh-icon-btn` (`--tonal` som standard i Android, vanlig för Fonder, valfri tonklass); utan pil börjar rubriken 16 in; rubriken avkortas på en rad; `bouncing` på prickarna medan något hämtas. Toppskärmar använder `<kh-header>`. |
| `<kh-header>` med `__icon`, `__name`, `__version` (valfri), `__trailing`, `__title` (`<kh-dots>` + `<span>`), `__subtitle` | `AppHeader` | Krymper från 144 till 64 med sidans (eller närmaste rullande förälders, eller `scroller="#id"`) rullning, fäller ut högst upp; `data-raised` när innehåll ligger under; `collapsedFraction` läses. Krymper också utan `kh.js` (se nedan). Kontot (`kh-avatar`) i `__trailing` får huvudets färg i ringen. |
| `<kh-toolbar>` med `__tabs`, `__tab` (`__label`, `__badge`), `__action` | `AppFloatingToolbar` | En flik som är `button` väljs (`aria-selected`) och meddelar `kh-select`; en länk följer appens `aria-current="page"`. `__action` med `popovertarget` öppnar en `kh-menu` ovanför sig (rullgardinen, `ActionMenuStyle.Popup`). `--fab-menu` gör samma meny till FAB-menyn (`ActionMenuStyle.Fab`): valen som kapslar i `--kh-primary`/`--kh-on-primary` (56 höga, ikon i radens storlek, knapptypsnittet, långa namn kapas) staplade ovanför knappen och linjerade med dess ytterkant (i RTL vänsterkanten), 8 emellan; en slöja i sidans bakgrund (78 %) över innehållet och flikraden; krysset (`kh-menu__close`, huvudknappens färger, "Stäng" eller menyns `data-close-label`) där knappen står – plusset vrids till ett kryss, en annan ikon blir `#close` i samma ikonfil (eller menyns `data-close-icon`). Valen växer fram från 0,8 och tonar in (stilla med `prefers-reduced-motion`). Tryck på slöjan, krysset, Esc eller ett val stänger. Valens markup är rullgardinens (`kh-menu__item` med `svg` och text). `--surface`, `--tonal`, `--filled` (`ToolbarStyle`), `--tertiary` (`ActionColor`), `--fixed` längst ned (innehållet behöver `--kh-toolbar-clearance`). |
| `<kh-refresh>` runt listan | `AppPullToRefresh` med prickar | Dragning högst upp: prickarna följer fingret, efter tröskeln meddelas `kh-refresh`; appen sätter `refreshing` medan den uppdaterar (inom 5 s). En uppdatering appen startat själv visar inga prickar här. Med `icon="…icons.svg#refresh"` visas uppdatera-ikonen i stället, som i android-ui 5.4.0. |
| `<kh-swipe label="Radera">` runt en rad (`tone="hide"` för dölj/arkivera) | `SwipeToDelete`, `SwipeToHide` | Svep åt vänster med finger eller penna (inte mus, inte från kantzonen 24 px): raden följer fingret med ikonen och `label` på felfärgen (`tone="hide"`: primärtonen) bakom. Ikonen ritar biblioteket: papperskorgen, med `tone="hide"` arkivet och med `icon="hide"` ett överstruket öga (`icon="archive"`/`"delete"` väljer de andra); en `svg` som appen lagt i `kh-swipe__background` står i stället. Orden (android-ui #140): **Radera** när något tas bort för gott, och då alltid med `kh-dialog`; **Arkivera** eller **Dölj** med `tone="hide"` och Ångra; aldrig "Ta bort"; efter en tredjedel av bredden eller ett snabbt drag meddelas `kh-swipe` och raden glider tillbaka (händelsen bubblar: en yttre `kh-swipe` får också en inre rads, så läs `event.target`). Svep åt höger går till sidan; elementet har `data-own-swipe="left"` för sidans eget sidledssvep. Raden ska också ha Radera synligt. I en utfälld `kh-foldout` får den klassen `kh-swipe--in-foldout` (`Foldout(inTintedFoldout)`): stängd platt på den tonade ytan, öppen på kortets yta, indragen `--kh-space-s`; en vanlig `kh-row` i den är alltid platt. |
| `<kh-segmented>` | `AppSegmentedChoice` | Ett val i taget i barnens `aria-checked` (eller `aria-pressed`/`aria-selected`), med tryck och pilar; meddelar `kh-select` (`detail: { index, value }`). |
| `<kh-stepper value="2" min="0" max="999" step="1" label="doser per dag">` | `QuantityStepper` | − och + i radtonens spår; knappen vid gränsen stängs av, `disabled` stänger båda. Knapparnas namn ur `label` ("Minska doser per dag"). Meddelar `change`; `value` läses och sätts som tal, egenskapen `format` (`(v) => text`) visar värdet med enhet (`valueText`). Knapparna 44, `--kh-stepper-button: 48px` för full tryckyta. Etiketten bredvid (`showLabel`): `<div class="kh-stepper-field">` med `<span class="kh-stepper-field__label" aria-hidden="true">`. |
| `<kh-time-picker value="07:30" step="5">` i en `kh-dialog` | `TimePickerPopup` (rullhjul, android-ui #106) | Timme och minut som två hjul i segmentvalets spår (`--kh-row-tint`), 24 timmar, som går runt. Rullas med fingret, mushjulet, genom att dra med musen (med snärt), pilarna upp och ned eller ett tryck på talet ovanför eller under. Medan musen drar har hjulet `kh-time-picker__wheel--dragging` (snäppet av). `value` läses och sätts som `"HH:MM"` (också medan dialogen är stängd); `step` är minuthjulets steg (standard 1) och en tid mellan stegen avrundas till närmaste. `change` meddelas när hjulet stannat på en ny tid. Dialogens rubrik är `--kh-type-headline` som i övriga dialoger, med luft ner till hjulen; Avbryt och OK är `kh-btn--text`. |

**Sidhuvudet utan `kh.js`:** en sida som inte laddar `kh.js` får samma ihopfällning med ren CSS, så länge
`<kh-header>` är odefinierat (`kh-header:not(:defined)`; laddas `kh.js` gäller dess mått och inget av det här).
`--kh-header-f` går från 0 till 1 med en rullningsdriven animering (`animation-timeline: scroll(nearest block)`) över
de första 80 px rullning, och höjden, ikonen, rubrikens läge, stil och bredd, namnet och undertiteln räknas ur den
som i `kh.js`. Skillnader mot `kh.js`:

- Det som rullar är närmaste rullande förälder; attributet `scroller` och `collapsedFraction` finns inte.
- Kontots bredd mäts inte: `--kh-header-trailing-size` (standard `48px`, en `kh-avatar`) håller rubrik och namn
  undan det. Sätt den om `__trailing` har något annat.
- Prickarna behöver sina två `<i>` i koden: `<kh-dots><i></i><i></i></kh-dots>`.
- Upphöjt (kortens färg och skugga) slår om direkt när innehåll rullat under, utan `kh.js` 200 ms-övergång, och
  utan `data-raised`.
- Versionen förankras efter namnet (`anchor()`) och lämnas bort med `position-visibility`; gränsen kan skilja en px
  från `kh.js`, som avrundar namnets bredd.
- Rubrikens spärrning glider i `em` i stället för i px: under en tiondels px ifrån halvvägs.

Galleriets sida [`gallery/utan-kh-js.html`](gallery/utan-kh-js.html) visar det (`AppHeader_css_*`), och provet
jämför måtten med `kh.js` vid varje rullning (högst en halv px ifrån).

Skillnader mot Android som är kända:

- **Text:** Compose trimmar radavståndet över första och under sista raden; här görs det med `text-box`
  (Chrome 133 och senare).
- **Skuggor:** Compose-skuggorna är omräknade till `box-shadow` (oskärpa = radien × 1,15 + 1). Jämförda
  med ögat, inte pixel för pixel.
- **En knapp som arbetar** får prickarna när appen lägger `<kh-dots bouncing>` i den; biblioteket ritar dem inte själv.
- **Sidhuvudets rubrik** byter storlek genom att textstorlek, radhöjd och vikt glider mellan de två stilarna, som Compose `lerp`.
- **Bred skärm** finns bara här (android-ui har inga fönsterklasser, Mats ok 2026-11-20, Kodhast/Husjakt#457): appen
  sätter `--kh-page-max` (innehållets bredd, t.ex. `1200px`) på en förälder, och `kh-header`, `kh-topbar` och
  `kh-page` ställer innehållet i den spalten med bakgrunden kant i kant. Utan variabeln är allt som i telefonen.
  `kh-frame` lägger i stället hela appen i ett kort med skugga (Mats önskemål 2026-11-27, Kodhast/Tidrapporten#82).
- **FAB-menyn** tonar bort när den stängs; i Android försvinner den direkt. Rullar valen (fler än ryms) följer krysset inte med, det står kvar på knappen som i Android.
- **Skuggor utan djup** (flikraden, huvudknappen, menyn, dra-ned) är Material 3:s nivåer i `--kh-scrim`.
- **Tidsväljaren** står i `kh-dialog`:s luft (16 mellan rubrik, hjul och knappar); Material 3:s TimePickerDialog har
  hjulen tätt under rubriken och mer luft under knapparna. Hjulen, talen och spåret är desamma.
- **Oskärpan bakom dialog och ark** (`AppBlur`, android-ui #104) är `backdrop-filter` på `::backdrop`: 12 i radie (som
  standardavvikelse 7,4, Skias omräkning) och slöjan 20 % i stället för 32 %. Android stänger av den i energisparläget;
  här stängs den av med `prefers-reduced-transparency` eller `--kh-blur: 0`. Måtten står inte i `tokens.json`.
- **Oskärpan under sidhuvudet** (`underHeaderBlur`, android-ui #105, 3.11.1) är ett band under `kh-header` och `kh-topbar`
  med `backdrop-filter` (radie 8) och en mask som tonar till skarpt på 24. Android låter radien växa med
  `overlappedFraction`; här tonar bandet in (med ihopfällningen i `kh-header`, de första 24 px rullning under
  `kh-topbar`). I vila syns ingen oskärpa.
- **Rörelsen:** Compose-fjädrarna (`fastSpatial`, `fastEffects`, `AppTransitions`) är kurvor med fast tid: 250 ms för menyns skala, 150 ms för toningen och 350 ms för skärmbytet. Menyn växer ut från knappens hörn (högerkanten), Android från menyns vänstra hörn.
- **En klickbar pill** får sin tryckyta på 48 utan att ta plats i layouten (Android tar platsen).

## Utveckla

```bash
npm ci
npm run kontroll          # tokens.css aktuell mot tokens.json + beteendeproven (Chromium)
npm run tokens            # skriv src/tokens.css efter att tokens.json bytts
npm run skarmdumpar       # screenshots/<Roborazzi-namn>_light|dark.png ur galleriet
npm run jamfor -- ../android-ui/ui-components/src/test/screenshots   # Android bredvid webben, i jamforelse/
```

Galleriet: öppna `gallery/index.html` i en webbläsare (`?tema=ljust` eller `?tema=mork`).

**En ny version:** höj `version` i `package.json` och lägg en rad i versionshistoriken i PR:en (`npm run kontroll` fäller när `src/`, `tokens.json` eller `icons.svg` ändrats utan det, `scripts/version.mjs`); efter sammanslagningen
taggas `main` med `v<version>`: Actions → Tagga → Run workflow på `main` (`tagga.yml`, bara för hand).

**Nya ikoner i android-ui:** kopiera `icons.svg` från android-ui:s `main` oförändrad, lägg nya namn i galleriets
`Webb_ikoner` (provet kräver samma ordning som i filen), kör `npm run skarmdumpar` och höj versionen.

Galleriets ikonsida behöver en webbserver eller Chrome med `--allow-file-access-from-files` (prov och skärmdumpar startar Chromium så).

**Nya tal i android-ui:** kopiera `tokens.json` från android-ui:s `main`, kör `npm run tokens` och
`npm run skarmdumpar`, och höj versionen.

## Versionshistorik

| Version | Ändring |
|---|---|
| 3.17.1 | Rättelser ur granskningen av hela biblioteket, med prov för samspelet (`test/samspel.test.mjs`). `kh-refresh`: ett drag i sidled, en rullad lista eller ett öppet ark inne i sidan startar ingen uppdatering. `kh-swipe`: en inre rad sveps själv, och ett stannat finger är inget snabbt drag. En gest som systemet avbryter meddelar varken `kh-swipe` eller `kh-refresh`. `kh-header` och `kh-refresh` följer `kh-frame` över 840; `--kh-page-max` får stå i rem eller `calc()`; versionen följer ett ändrat namn. En delad meny gäller alltid knappen som öppnade den; FAB-menyn flyttar med när telefonen vrids. `kh-time-picker`: snabba piltryck räknas alla, och värdet gäller när dialogen stängs mitt i rullningen. `kh-segmented` meddelar ett tomt värde som tomt, `kh-stepper` klarar `value` före `max`, `kh-account-menu` behåller fokus, `kh-favorite` följer `aria-disabled`. Inaktiv `kh-btn--destructive-text` (och textknappar med `aria-disabled`) är genomskinlig; ett valt väntande chip visar sin ikon. Inga bilder omtagna |
| 3.17.0 | Ny del: stegraden `kh-steps` (#59) för en guide i flera steg – ett piller per steg, klart/aktivt (`aria-current="step"`)/kommande, delar på bredden och kortas med ellips så att fyra steg ryms på 320. Ingen motsvarighet i android-ui (godkänd avvikelse från regel 1). Nya bilder: `Steps_lagen` |
| 3.16.0 | Tryckytan är minst 48 × 48 (#54), som `minimumInteractiveComponentSize` i android-ui, utan att delarna ser större ut: chip, segmentval, stegarens knappar, reglaget och meddelandets åtgärd (pill och kompakt knapp hade det redan). Där `::before` ritar något växer tryckläget (`::after`) och dess färg stannar på delens yta. `--kh-toolbar-clearance` räknar med telefonens nedre safe area (`calc(96px + env(safe-area-inset-bottom))`), som den fasta flikraden själv; apparna ska inte längre lägga till den. Nytt prov: varje klickbar del i galleriet träffas i en 48-ruta runt mitten |
| 3.15.0 | Texten följer telefonens textstorlek (#53): textens tal (`--kh-type-*`) står i rem i stället för px, så att Chrome på Android skalar dem när appen har `<meta name="text-scale" content="scale">`, som sp i android-ui. Luft, hörn, ikoner och tryckytor står kvar i px (dp). Tidshjulets tal stannar i px (hjulets rader är fasta). Flikraden och siffermärket har minsta höjd i stället för fast, och det tomma lägets texter bryter ett långt ord. Galleriet visar texten vid 130 % med `?text=130`, och stressprovet körs också vid 130 %. Vid 100 % är allt oförändrat (inga bilder omtagna) |
| 3.14.2 | Delarna i en kolumn krymper aldrig (#52): en regel för alla kolumner (kort, dialog, ark, utfällt, omordning, meny, tomt läge) ersätter arkets, så att en rad med `min-block-size` inte krymper och ritas över nästa del i en dialog eller ett kort med maxhöjd (Husjakts kartkort). Menyn är högst så hög som utrymmet vid knappen och rullar, vänder åt båda hållen i ett hörn, och en lång menyrad bryts inom 280. Meddelandets långa ord bryts i stället för att trycka ut åtgärden, och flikens etikett avslutas med ellips. Nya prov: varje kolumn i stilmallen, menyn i hörnen och stressprovet med lång text (`test/stress.test.mjs`) |
| 3.14.1 | Ett ark längre än skärmen rullar utan att delarna krymper: `.kh-sheet[open] > *` får `flex-shrink: 0`. Förut krympte en rad (`min-block-size: 56px`) och dess text ritades över nästa del (Tidrapportens frånvaroark på telefonen). Inga bilder omtagna: galleriets ark är kortare än skärmen |
| 3.14.0 | Röstknappens mitten (`data-vote="neutral"`) är som standard neutral grå, platta `--kh-outline-variant` och ansikte `--kh-on-surface-variant`, i stället för primärtonen, som android-ui 5.11.0 (android-ui #153, web-ui #49). Med primärtonen såg mitten ut som den positiva (Husjakts Kanske som Ja). Appens `--kh-vote-neutral(-container)` gäller som förut. Omtagna: `VoteButton_lagen`, `VoteButton_meny`, `VoteMark_lagen` |
| 3.13.0 | Kort lika i alla appar (android-ui #145): `kh-cards` ställer kort under varandra med 16 emellan (D-1); i `kh-card` blir `--kh-radius-row` kortets radie minus kortets luft (22 − 12 = 10), så att rader, `kh-foldout` och `kh-swipe` i ett kort delar centrum med kortet; utanför kort som förut. `tokens.json` från android-ui 5.7.0 (`--kh-radius-tile`). Ny skärmdump `Kort_stapel`; omtagna där rader står i kort |
| 3.12.0 | FAB-menyn i flikraden (Kodhast/android-ui#144, `ActionMenuStyle.Fab`): `kh-toolbar--fab-menu` gör huvudknappens `kh-menu` till kapslar i primärfärgen ovanför knappen, slöja (78 % av sidans bakgrund) och krysset `kh-menu__close`; rullgardinen oförändrad utan klassen. Valfri ikon i meddelandet: `kh-snackbar__icon` (24, `--kh-inverse-primary`). D-3-provet räknar en öppen FAB-meny som eget fönster med krysset som primär handling. Nya skärmdumpar `AppFloatingToolbar_fabmeny`, `_fabmeny_tertiary`, `_fabmeny_djup`, `_fabmeny_rtl`, `Webb_meddelande_ikon`; övriga oförändrade |
| 3.11.0 | Rörelsen som i Android (android-ui #142): `kh-menu` tonar in och växer från 0,9 ut från knappen och tonar bara bort (`AppMenu`); skärmbyten med `document.startViewTransition({ update, types: ['kh-forward'] })` (eller `kh-back`) glider en fjärdedel och tonas som `AppTransitions`. Ny variabel `--kh-motion-emphasized`. Inga skärmdumpar ändrade |
| 3.10.0 | `<kh-account-menu>` för kodhast.com (android-ui #142): `sign-out-text` (egen text i frågan "Logga ut?", där utloggningen gäller alla webbappar med samma inloggning) och `no-settings`/`no-about` (utan raden Inställningar/Om) |
| 3.9.0 | Kontomenyn som i android-ui (android-ui #142): `<kh-account-menu>` med avatar, kontorad, Inställningar, Komponentgalleri, appens undantagsrader, Om med "Ny version X finns", Logga ut med frågan eller Logga in; frågan efter en ny version (`version-url`, `kh-update`) och pricken `kh-header__version[data-update]` (AppHeader). `kh-menu__text`, `__supporting`, pil och linje i menyn. Nya skärmdumpar `AccountMenu_inloggad`, `AccountMenu_ny_version`, `AccountMenuAvatar_utloggad`, `AppHeader_ny_version` |
| 3.8.0 | Svep åt vänster lika i alla appar (android-ui #140): `kh-swipe` ritar ikonen själv före texten (papperskorg; `tone="hide"` arkiv; nytt `icon="hide"` överstruket öga, `icon="archive"`/`"delete"`), som mask i textens färg, så att ingen app kan glömma den; papperskorgen växer och skakar förbi gränsen som förut. En `svg` som appen lagt i bakgrunden står i stället. Regeln för orden i README. Omtagen `SwipeToDelete_svept` (med Dölj och Arkivera); övriga oförändrade |
| 3.7.0 | Röstknappen, som android-ui 5.5.0 (android-ui #138, ansiktena K1; web-ui #38): `kh-vote` med menyn `kh-menu--icons` och `kh-vote__choice`, märket `kh-vote-mark`, händelsen `kh-vote`, färgerna `--kh-vote-up(-container)`, `--kh-vote-neutral(-container)`, `--kh-vote-down(-container)`; ögonen hoppar en gång vid en ny röst, stilla med `prefers-reduced-motion`. `icons.svg` och `tokens.json` ur android-ui 5.5.0 (ikonerna `vote-*`, `radius.voteTile` = `25%` → `--kh-radius-vote-tile`; `scripts/tokens.mjs` tar nu en andel i procent). Nya skärmdumpar `VoteButton_lagen`, `VoteButton_egna_farger`, `VoteButton_meny`, `VoteMark_lagen`; omtagen `Webb_ikoner` |
| 3.6.0 | Ikonernas rörelser, som android-ui 5.4.0 (#134 del 2, Diskret, papperskorg B), stilla med `prefers-reduced-motion`: plusset (`#add`) i `kh-toolbar__action` vrids till ett kryss när menyn är öppen; klockan i en växelrad (`kh-switch-row__icon`) ringer när växeln slås på; ny `kh-favorite` (stjärnan växlar och studsar, `kh-favorite`-händelsen); `kh-swipe` får `data-armed` förbi gränsen – bakgrunden blir helröd och en `svg` i den (papperskorgen, före texten) växer och skakar; `<kh-refresh icon="…icons.svg#refresh">` visar ikonen i stället för prickarna, vriden med dragningen och snurrande under uppdateringen (utan `icon` prickarna som förut). Ny skärmdump `Webb_ikonrorelser`; övriga oförändrade |
| 3.5.0 | Ikonerna (android-ui #134, del 1, som android-ui 5.3.0): `icons.svg`, android-ui:s 71 Lucide-ikoner som sprite för `<use>` i `kh-icon`, kopierad oförändrad från android-ui; i `files` och `exports`. Galleriets ikonsida och skärmdumpen `Webb_ikoner`; provet håller sidan lika med filen och att varje ikon ritas i 24 × 24 utan egen färg |
| 3.4.0 | Utfälld rad i utfälld rad (Husjakt #543, variant A, som android-ui 5.2.0): `kh-swipe--in-foldout` – en raderbar rad i en utfälld `kh-foldout` ligger stängd platt på den tonade ytan och öppen på kortets yta, indragen; en vanlig rad i den (en länk) är alltid platt. Rättat: `kh-btn--destructive-text` lyftes av `kh-depth` som en tonad knapp; nu bara krympning vid tryck, som `AppButton` (gällde alla webbappar med djup). Provet för tidsväljarens snärt var instabilt: det läste värdet mitt i glidningen och väntade på fel hjul; nu väntar det tills hjulen står still. Ny skärmdump: `Foldout_inre` |
| 3.3.0 | `kh-time-picker`: hjulen går att dra med musen på datorn, med snärt som med fingret (högst 30 tal); ett klick väljer talet som förut. Ny modifierare `kh-time-picker__wheel--dragging` (snäppet av medan musen drar), muspekaren grab (Kodhast/web-ui#33) |
| 3.2.1 | Rättelse i `kh-frame`: ramens marginal stannar i `body` (`display: flow-root`), så att en app med `min-height: 100dvh` på `body` inte får en sida som rullar 32 px på bred skärm (hittat i Tidrapporten#82) |
| 3.2.0 | Ramen `kh-frame` (#29, bara webben): på bred skärm (från 840) ligger appen i ett kort, 600 brett med hörn 16 och skugga mot en mörkare bakgrund; kortet rullar och håller det fasta inom sig. Variablerna `--kh-frame-max`, `--kh-frame-margin`, `--kh-frame-radius`, `--kh-frame-backdrop`, `--kh-frame-shadow`. Galleriet `ram.html`, skärmdump `Webb_ram` |
| 3.1.0 | `kh-avatar--offline`: inloggad utan anslutning en grå ihålig ring (`--kh-outline`) på pluppens plats (android-ui 5.1.0). Pluppen betyder inloggad och ansluten; utloggad sätter appen ingen av klasserna. Omtagen skärmdump `AccountAvatar_lagen` |
| 3.0.0 | **Brytande:** variabeln `--kh-online` är borttagen. Pluppen på `kh-avatar--online` är samma gröna i alla appar (android-ui 5.0.0, `OnlineColor`): `--kh-color-online-light` #1E8E3E och `--kh-color-online-dark` #6DD58C ur tokens.json, vald med `light-dark()` efter appens `color-scheme` (Mats 2026-11-27). Ingen app satte `--kh-online`. Omtagna skärmdumpar med avataren |
| 2.3.0 | Dra för att ändra ordning, `kh-reorder` (#23, bara webben): handtag, platsen som lämnas, linjen där raden hamnar och den lyfta raden; med djup djupets skugga. Skärmdumpar `Webb_dra_ordning` och `Webb_dra_ordning_djup` |
| 2.2.0 | Periodväljaren `kh-period` (#22, bara webben, ur Tidrapportens mockup): pilar och en etikett med kalenderikon i radtonens spår; med djup sänkt spår och lyft etikett. Skärmdumpar `Webb_periodvaljare` och `Webb_periodvaljare_djup` |
| 2.1.0 | Sidhuvudet utan `kh.js` (#24): ett odefinierat `<kh-header>` krymper från 144 till 64 med ren CSS – en rullningsdriven animering för `--kh-header-f` (nu registrerad med `@property`), rubrikens stil som animering mellan `screen-title` och `section-title`, undertiteln och versionen förankrade med `anchor()`, upphöjt efter ihopfällningen. Ny variabel `--kh-header-trailing-size` (standard `48px`) gäller bara utan `kh.js`. Med `kh.js` oförändrat. Nya skärmdumpar på galleriets sida `utan-kh-js.html`: `AppHeader_css_vila`, `AppHeader_css_halvvags`, `AppHeader_css_ihopfalld`, `AppHeader_css_synkar` |
| 2.0.0 | **Brytande**, som android-ui 4.0.0 (android-ui #128, skill `android:designregler` D-3): `kh-btn` utan variant är tonad i stället för fylld; den fyllda heter `kh-btn--primary`. **Appen måste** lägga till `kh-btn--primary` på den knapp som ska vara vyns primära – annars blir den tonad. `kh-btn--secondary` finns kvar. Nytt: `src/prov.js` (export `./prov.js`) med `assertSinglePrimaryAction(page)` och `countPrimaryActions()` för appens Playwright-prov. Galleriet sätter `--primary` där det visade en fylld knapp; inga skärmdumpar omtagna |
| 1.13.1 | Tidsväljaren som android-ui 3.12.0 (#123): talen 52 höga, `--kh-type-time-wheel` 500 45px/52px (var 400 57px/64px), grannarna 32/45 av talet och vikt 400, tabulära siffror; rubriken i `--kh-type-headline` som övriga dialoger med luft ner till hjulen. Omtagna: `TimePickerPopup_oppen`, `TimePickerPopup_djup` |
| 1.13.0 | Kryss, växel och stegare som i android-ui: `kh-check` (`MorphingCheck`, ringen fjädrar till en kaka med bock) och `kh-check-row` (`CheckRow`, klar och tonad när ikryssad, `--plain`), `kh-switch` och `kh-switch-row` (`SwitchControl`, `SwitchRow`, `--inactive`), `<kh-stepper>` och `kh-stepper-field` (`QuantityStepper`, `format`, `--kh-stepper-button`); alla med djup i `kh-depth`. Nya skärmdumpar: `CheckRow_varianter`, `SwitchRow_varianter`, `QuantityStepper_varianter`, `QuantityStepper_etikett`, `Webb_kryssrad_djup`, `Webb_reglage_djup`, `Webb_stegare_djup` |
| 1.12.0 | Progressiv oskärpa under sidhuvudet som i android-ui 3.11.1 (#105): innehållet som rullat in under `kh-header` och `kh-topbar` är suddigt vid kanten (radie 8) och skarpt 24 längre ned; tonar in med rullningen, `--kh-blur: 0` stänger av. `kh-header` klipper bara i sidled. Nya skärmdumpar: `EntityListScreen_rullad`, `Webb_topprad_rullad` |
| 1.11.0 | Oskärpa bakom dialog och ark som i android-ui 3.8.0 (#104): `kh-dialog` och `kh-sheet` suddar innehållet bakom (`AppBlur.behindRadius` 12) och slöjan blir 20 %. `--kh-blur: 0` stänger av. Nya skärmdumpar: `AppBottomSheet_oskarpa`, `ConfirmDialog_oskarpa` (hela fönstret, `data-helskarm`) |
| 1.10.0 | Samma radering av en rad som i android-ui 3.9.0 (#118): `<kh-swipe>` (svep åt vänster, `kh-swipe`-händelsen, `tone="hide"`), `kh-foldout__actions` och `kh-btn--destructive-text`. Nya skärmdumpar: `Foldout_radera`, `SwipeToDelete_svept` |
| 1.9.0 | Utfällbar rad `kh-foldout` (Husjakt #518, variant A): utfälld ligger hela delen på en tonad yta (`--kh-foldout-surface`, standard `--kh-row-tint`) med radens hörn, så att det syns vad som hör till raden. Tryckläget hovrar bara med mus (`@media (hover: hover)`): i Chrome på Android fastnade det grå lagret efter ett tryck. Ny skärmdump: `Foldout_oppen` |
| 1.8.0 | Tidsväljaren som rullhjul (android-ui #106: `TimePickerPopup` med `TimeScroll`): `<kh-time-picker>` med timme och minut i två hjul i segmentvalets nedsänkta spår, 100 × 120 med tal 56 höga i `--kh-type-time-wheel`; talet i mitten i `--kh-on-surface`, grannarna i `--kh-outline` (rullningsdriven animering). Hjulen går runt, `step` ger minuthjulets steg, `value` och `change`. Ikonknapp sist i textfältet: `kh-icon-btn` i `kh-field` (för kalendern som öppnar tidsväljaren). Nya skärmdumpar: `TimePickerPopup_oppen`, `TimePickerPopup_djup`, `Webb_textfalt_ikonknapp` |
| 1.7.0 | Segmentvalet animerar bytet (android-ui #100, 3.5.0): med `.kh-depth` är den valda pillen spårets `::before` och glider till nytt val med Expressives fjäder (`--kh-segment-glide`, `linear()`); texten byter färg och bocken växer fram i stället för att texten hoppar. Antal (2–4) och valt index läses med `:has()` ur barnens `aria-pressed/-checked/-selected`, så det fungerar också för en vanlig `.kh-segmented` som appen själv sätter valet i, utan kh.js; höger till vänster speglas. Pillen krymper när det valda segmentet trycks. Samma stillbild, inga omtagna skärmdumpar |
| 1.6.1 | Textfältets etikett på kanten står mitt på kantlinjen vilken radhöjd appen än ger `--kh-type-item-subtitle` (`translateY(-50%)` i stället för fasta −8 px), så att kanten bryts bakom texten som i AppTextField. Med Husjakts 16/22 gick linjen förut genom texten. Omtagna: `AppTextField_lagen` |
| 1.6.0 | Segmentvalet med mer djup (android-ui #97, 3.4.0): med `kh-depth` ligger `kh-segmented` i ett sänkt spår (`--kh-row-tint` och en svag inre skugga) och det valda segmentet lyfts som en egen pill med knapparnas skugga, skimmer och ljuskant; ovalda utan kontur i `--kh-on-surface-variant`. Samma höjd (40 px) och märkning. Utan `kh-depth` oförändrat. Omtagna: `Valda_djup` |
| 1.5.0 | Menyn vid valfri knapp: `kh-menu` förankras vid knappen som öppnar den med `popovertarget`, under knappen och linjerad med dess högerkant, ovanför när det inte ryms. Förut förankrades bara flikradens huvudknapps meny. Flikradens meny som förut. |
| 1.4.0 | Versionen i sidhuvudet (android-ui #95, `AppIdentity.version`): `.kh-header__version` efter `__name` – litet (`kh-type-caption`), dämpat, på namnets baslinje, tonar bort med namnet och lämnas bort helt när den inte ryms bredvid ett helt namn. `kh.js` placerar den. Utan elementet är allt som förut. |
| 1.3.0 | Bred skärm: `--kh-page-max` ställer `kh-header`, `kh-topbar` och nya `kh-page` i en spalt; nya kortrutnätet `kh-grid` (en spalt under 600, annars spalter om minst 300). Utan variabeln oförändrat. |
| 1.2.0 | Toppraden `kh-topbar` (`AppTopBar`, liten) för underskärmar: tillbakapil, prickar och rubrik, åtgärder till höger. |
| 1.1.1 | Meddelandet (`kh-snackbar-host`) står ovanför en fast flikrad (`kh-toolbar--fixed`), som i Android, i stället för under den. |
| 1.1.0 | Ikonknappen `kh-icon-btn` (`AppIconButton`): vanlig och `--tonal`, valfri ton, med djup lyft och tryck till 0,92. |
| 1.0.0 | Första stabila versionen (W4): samma delar som 0.2.0, och taggen `v1.0.0`. Från och med nu gäller semver fullt ut: en borttagen eller omdöpt klass, variabel, element, attribut eller händelse är major. |
| 0.2.0 | Beteendet (W3): `kh.js` med `<kh-dots>`, `<kh-header>`, `<kh-toolbar>`, `<kh-refresh>` och `<kh-segmented>`; menyn `kh-menu`, laddningen `kh-loading`, prickarna i en knapp som arbetar. Nya färger: `--kh-secondary`, `--kh-tertiary` (med `on-`), `--kh-toolbar`, `--kh-on-toolbar`. |
| 0.1.0 | Grunden (W2): `tokens.css` ur android-ui:s `tokens.json`, utseendelagret `kh.css` med kort, rad, knapp, chip, segmentval, pill, meddelanderad, fält, dialog, ark, meddelande, tomt läge, avdelare och avatar, galleriet, skärmdumpar och beteendeprov. |

## Licens

MIT. Galleriets typsnitt Roboto är under SIL Open Font License ([gallery/fonts/OFL.txt](gallery/fonts/OFL.txt)).
