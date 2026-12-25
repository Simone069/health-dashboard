# Personal Health Dashboard

Persönliches Dashboard für Gesundheitsdaten aus Google Health (Fitbit, Pixel Watch und weitere verbundene Quellen).
Gebaut mit Next.js, TypeScript, Tailwind CSS, Recharts und Supabase. Es nutzt ausschliesslich die
[Google Health API v4](https://developers.google.com/health) und Google OAuth 2.0, nicht die alte Fitbit Web API.

| Seite | Inhalt |
| --- | --- |
| Overview | aktuelle Herzfrequenz, Ruhepuls, HRV, Schritte, Schlafdauer, aktive Minuten |
| Activity | Laufen, Velo, Schwimmen und weitere Aktivitäten, Dauer, Herzfrequenzverlauf pro Aktivität |
| Sleep | Schlafdauer, Phasen, Verlauf der Nacht, Historie |
| Recovery | HRV, Ruhepuls, Atemfrequenz, Sauerstoffsättigung, Hauttemperatur, VO₂max |
| Analytics | Wochen- und Monatsübersichten, historische Diagramme, Zeitraumvergleiche |
| Training | erkannter Split, Empfehlung für heute, Pause pro Muskelgruppe, Wochenplan |
| Ernährung | Kalorienziel, Protein, Fett, Kohlenhydrate, Gewichtsverlauf |
| Profil | Geburtsdatum, Grösse, Gewicht, Ziel |
| Verbindung | Status, Berechtigungen, letzte Synchronisationen, Trennen und Löschen |

## 1. Mit Beispieldaten starten

Du brauchst Node.js 22 oder neuer. Google und Supabase sind dafür nicht nötig.

```bash
npm install
```

```bash
cp .env.example .env.local
```

```bash
npm run dev
```

Öffne `http://localhost:3000`. Mit `DEMO_MODE=true` zeigt die App Beispieldaten und kennzeichnet sie auf jeder Seite.

## 2. Supabase einrichten

1. Erstelle auf [supabase.com](https://supabase.com/dashboard) ein neues Projekt, am besten mit einer Region in deiner Nähe.
2. Öffne **SQL Editor**, füge den ganzen Inhalt von
   [`supabase/migrations/20261225120000_health_dashboard.sql`](supabase/migrations/20261225120000_health_dashboard.sql) ein und klicke auf **Run**.
3. Mach dasselbe mit [`supabase/migrations/20261225180000_training_and_nutrition.sql`](supabase/migrations/20261225180000_training_and_nutrition.sql).
   Hast du die erste Datei schon früher ausgeführt, brauchst du nur noch diese. Vorhandene Daten bleiben unverändert.
4. Prüfe im **Table Editor**, ob elf Tabellen da sind: `app_users`, `google_connections`, `daily_metrics`, `activities`,
   `sleep_sessions`, `heart_rate_buckets`, `latest_heart_rate`, `sync_runs`, `user_profiles`, `activity_labels`, `body_measurements`.
5. Kopiere die Projekt-URL (`https://<projekt>.supabase.co`) nach `SUPABASE_URL`.
6. Öffne **Settings > API Keys** und kopiere den **Secret Key** (`sb_secret_...`) nach `SUPABASE_SECRET_KEY`.

Den Publishable Key brauchst du nicht, und unter **Authentication** musst du nichts einstellen: Die Anmeldung macht die App
selbst über Google. Row Level Security ist auf allen Tabellen aktiv, ohne Freigabe für den Browser. Nur der Server kommt an die Daten.

## 3. Google Cloud einrichten

**Vorher:** Richte die Google-Health-App auf dem Handy mit deinem **privaten** Google-Konto ein (oder ziehe dein Fitbit-Konto
dorthin um). Google Workspace-Konten unterstützt die Health API nicht.

Es gibt zwei Wege. Beide verlangen dieselben Weiterleitungs-URIs:

- lokal: `http://localhost:3000/api/auth/callback`
- online: `https://<deine-app>.vercel.app/api/auth/callback`

Die URI muss zeichengenau stimmen und zu `APP_URL` passen.

### Weg A: Personal Mode (zuerst versuchen)

Dieser Modus ist für Apps gedacht, die nur du selbst nutzt. Er braucht keine Prüfung durch Google, und der Zugriff läuft nicht nach 7 Tagen ab.

1. Öffne [Personal Mode in der Google Cloud Console](https://console.cloud.google.com/auth/overview/personal), angemeldet mit
   genau dem Konto, dessen Gesundheitsdaten du sehen willst.
2. Lass ein **neues** Projekt anlegen. Der Modus lässt sich für ein Projekt später nicht mehr ändern.
3. Wähle als Application type **Web application** und trage die Weiterleitungs-URIs ein.
4. Akzeptiere die Bedingungen und klicke auf **Continue**.
5. Kopiere **Client ID** und **Client secret** sofort. Das Secret zeigt Google nur einmal.
6. Öffne die [Google Health API in der API Library](https://console.cloud.google.com/apis/library/health.googleapis.com), wähle
   dasselbe Projekt und klicke auf **Enable**.

> Personal Mode steht in der allgemeinen Google-Cloud-Hilfe. Die Dokumentation der Health API beschreibt nur Weg B. Lehnt Google
> die Health-Berechtigungen in diesem Modus ab, nimm Weg B mit einem eigenen Projekt.

### Weg B: External und Testing (Weg der Health-API-Dokumentation)

1. Erstelle in der [Google Cloud Console](https://console.cloud.google.com/) ein Projekt.
2. Aktiviere die [Google Health API](https://console.cloud.google.com/apis/library/health.googleapis.com).
3. Öffne [Google Auth Platform](https://console.cloud.google.com/auth/overview) und fülle App-Name und Kontakt-E-Mail aus.
4. **Audience:** Wähle **External**, lass den Status auf **Testing** und trage dein Google-Konto unter **Test users** ein.
5. **Data Access > Add or remove scopes:** Füge diese drei Berechtigungen hinzu, alle nur lesend:

   ```text
   https://www.googleapis.com/auth/googlehealth.activity_and_fitness.readonly
   https://www.googleapis.com/auth/googlehealth.health_metrics_and_measurements.readonly
   https://www.googleapis.com/auth/googlehealth.sleep.readonly
   ```

6. **Clients > Create client:** Wähle **Web application**, trage die Weiterleitungs-URIs ein und kopiere Client ID und Client secret.

**Im Status Testing läuft der Zugriff nach 7 Tagen ab.** Danach musst du unter **Verbindung** neu verbinden. Die App zeigt das Datum an.
Mit **Publish app** (In production) entfällt diese Frist in der Regel. Ohne Prüfung zeigt Google dann eine Warnung vor einer nicht
verifizierten App und erlaubt höchstens 100 Personen. Für mehr Personen verlangt Google eine Verifizierung mit Sicherheitsprüfung.

## 4. Umgebungsvariablen

| Variable | Wert |
| --- | --- |
| `DEMO_MODE` | `false` für echte Daten |
| `APP_URL` | Adresse der App ohne Schrägstrich am Ende |
| `APP_TIMEZONE` | z. B. `Europe/Zurich` |
| `ALLOWED_GOOGLE_EMAILS` | deine Google-Adresse; nur sie darf sich anmelden |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | aus Schritt 3 |
| `SUPABASE_URL`, `SUPABASE_SECRET_KEY` | aus Schritt 2 |
| `TOKEN_ENCRYPTION_KEY`, `SESSION_SECRET`, `CRON_SECRET` | drei verschiedene Zufallswerte |

Alle drei Zufallswerte erzeugen (Windows, macOS und Linux) und die Zeilen übernehmen:

```bash
node -e "for (const n of ['TOKEN_ENCRYPTION_KEY','SESSION_SECRET','CRON_SECRET']) console.log(n + '=' + require('crypto').randomBytes(32).toString('base64'))"
```

Lokal gehören die Werte in `.env.local`, online in die Einstellungen von Vercel, nie ins Repository. Keine Variable darf mit
`NEXT_PUBLIC_` beginnen. Bewahre `TOKEN_ENCRYPTION_KEY` auf: Mit einem neuen Wert musst du Google Health neu verbinden.

Fehlt ein Wert, nennt die Seite `/setup` ihn beim Namen. Danach meldest du dich an, öffnest **Verbindung** und klickst auf
**Google Health verbinden**. Lass im Google-Fenster alle drei Berechtigungen angekreuzt.

## 5. Auf Vercel veröffentlichen

1. Importiere das Repository auf [vercel.com/new](https://vercel.com/new).
2. Trage unter **Settings > Environment Variables** alle Werte aus Schritt 4 ein, mit `APP_URL=https://<deine-app>.vercel.app`.
3. Trage dieselbe Adresse mit `/api/auth/callback` in Google Cloud als Weiterleitungs-URI ein.
4. Starte ein neues Deployment, damit die Werte gelten.

`vercel.json` richtet die tägliche Synchronisation ein. Vercel sendet dabei `CRON_SECRET` automatisch mit.

## Synchronisation

- **Erster Lauf:** holt bis zu 365 Tage. Reicht die Zeit nicht, macht der nächste Lauf dort weiter.
- **Automatisch:** täglich zwischen 4 und 5 Uhr UTC über Vercel Cron, dazu beim Öffnen der App, wenn der letzte Lauf über 30 Minuten her ist.
- **Herzfrequenzverlauf pro Tag:** wird rückwirkend für 14 Tage geladen, Tageswerte für 365 Tage.
- **Von Hand:** mit dem Button **Synchronisieren**.
- **Überlappung:** Jeder Lauf liest die letzten 3 Tage erneut, weil Uhren Daten verspätet übertragen.

Die «aktuelle Herzfrequenz» ist der letzte Wert, den dein Gerät an Google übertragen hat, kein Live-Signal. Die App zeigt den Messzeitpunkt dazu.

## Training und Ernährung

Beides sind Faustregeln, keine medizinische Beurteilung. Die Regeln stehen in `src/lib/coach` und in der App selbst.

- **Split:** Google meldet nur «Krafttraining», keine Muskelgruppen. Ordne deine Einheiten unter **Training** zu, oder schreibe «Push»,
  «Pull», «Beine», «Oberkörper», «Unterkörper» oder «Ganzkörper» in die Notiz der Google-Health-App. Ab drei zugeordneten Einheiten in
  4 Wochen (und mindestens 60 % aller Krafteinheiten) wird der Split erkannt.
- **Empfehlung für heute:** Auffällig sind HRV unter und Ruhepuls über deinem üblichen Bereich (Mittelwert ± eine Standardabweichung der
  letzten 28 Tage), weniger als 6 Stunden Schlaf, mehr als das 1.5-Fache deines üblichen Umfangs und 6 Trainingstage am Stück.
  Ein Zeichen bedeutet locker trainieren, ab zwei wird ein Ruhetag empfohlen.
- **Kalorien:** Grundlage ist dein gemessener Verbrauch der letzten 28 Tage. Fehlen noch 10 Tage mit Daten, rechnet die App mit
  Mifflin-St Jeor und deiner Aktivität im Alltag. Abnehmen: 15 % weniger, höchstens 500 kcal und nie unter dem Ruheumsatz.
  Aufbauen: 10 % mehr, höchstens 300 kcal.
- **Schutzregeln:** kein Kalorienziel unter 18 Jahren, kein Defizit bei Untergewicht.
- **Nicht enthalten:** was du gegessen hast. Google bietet dafür eine eigene Berechtigung, die diese App nicht verlangt.

## Verwendete Endpunkte

Alle unter `https://health.googleapis.com/v4/users/me/`, geprüft mit dem Discovery-Dokument der API:

| Methode | Datentypen |
| --- | --- |
| `GET identity` | Zuordnung des Google-Health-Profils |
| `GET dataTypes/{typ}/dataPoints` | `heart-rate`, `height` (letzter Wert) |
| `POST dataTypes/{typ}/dataPoints:dailyRollUp` | `steps`, `distance`, `total-calories`, `active-minutes`, `active-zone-minutes`, `heart-rate`, `weight` |
| `GET dataTypes/{typ}/dataPoints:reconcile` | `daily-resting-heart-rate`, `daily-heart-rate-variability`, `daily-respiratory-rate`, `daily-oxygen-saturation`, `daily-sleep-temperature-derivations`, `daily-vo2-max`, `sleep`, `exercise` |
| `POST dataTypes/{typ}/dataPoints:rollUp` | `heart-rate` (Verlauf pro Tag und Aktivität) |

Quellen: [Datentypen](https://developers.google.com/health/data-types), [Berechtigungen](https://developers.google.com/health/scopes),
[Einrichtung](https://developers.google.com/health/setup), [Limits](https://developers.google.com/health/rate-limits).

Welche Werte ankommen, hängt vom Gerät ab. Liefert Google nichts, zeigt die App einen Hinweis statt einer Zahl.

## Sicherheit

- Anmeldung und Datenfreigabe sind getrennt. Beide nutzen den Authorization Code Flow mit PKCE, `state` und `nonce`.
- Refresh und Access Tokens liegen nur in Supabase, verschlüsselt mit AES-256-GCM. Der Schlüssel liegt nur auf dem Server.
- Der Browser erhält ein verschlüsseltes HttpOnly-Cookie, nie Tokens oder API-Schlüssel.
- Nur Adressen aus `ALLOWED_GOOGLE_EMAILS` kommen hinein.
- **Verbindung > Google Health trennen** widerruft den Zugriff bei Google und löscht auf Wunsch alle Gesundheitsdaten.

## Wenn etwas nicht klappt

| Meldung | Lösung |
| --- | --- |
| `redirect_uri_mismatch` | Weiterleitungs-URI in Google Cloud und `APP_URL` müssen genau zusammenpassen |
| `access_denied` | Konto unter **Test users** eintragen (Weg B) oder mit dem Konto anmelden, dem das Projekt gehört (Weg A) |
| Google Health API nicht aktiviert | API im selben Projekt aktivieren wie den OAuth-Client, dann einige Minuten warten |
| Kein Google-Health-Profil | Google-Health-App mit demselben privaten Konto einrichten |
| Berechtigung fehlt | neu verbinden und alle drei Berechtigungen ankreuzen |
| Neu verbinden | Zugriff abgelaufen oder widerrufen; bei Weg B im Status Testing nach 7 Tagen normal |
| Datenbank-Update nötig | zweite SQL-Datei aus Schritt 2 im SQL Editor ausführen |
| Konto nicht freigeschaltet | Adresse in `ALLOWED_GOOGLE_EMAILS` prüfen |

## Entwicklung

```bash
npm run typecheck
npm run lint
npm test
npm run build
```

| Ordner | Inhalt |
| --- | --- |
| `src/app` | Seiten und API-Routen |
| `src/components` | Oberfläche und Diagramme |
| `src/lib/google` | OAuth, Health-API-Client, Umrechnung, Synchronisation |
| `src/lib/coach` | Regeln für Split, Erholung und Ernährung |
| `src/lib/server` | Konfiguration, Verschlüsselung, Sitzung, Supabase |
| `src/lib/data` | Datentypen, Auswertungen, Beispieldaten |
| `supabase/migrations` | Datenbankschema |

Die App ersetzt keine medizinische Beratung.
