export const AUTH_ERRORS: Record<string, string> = {
  state: "Der Anmeldevorgang ist abgelaufen oder ungültig. Bitte versuche es erneut.",
  denied: "Du hast den Zugriff bei Google abgebrochen.",
  google: "Google hat die Anfrage abgelehnt. Prüfe Client-ID, Client-Secret und Weiterleitungs-URI in der Google Cloud Console.",
  not_allowed: "Dieses Google-Konto ist nicht freigeschaltet. Trage die Adresse in ALLOWED_GOOGLE_EMAILS ein.",
  session: "Deine Sitzung ist abgelaufen. Melde dich erneut an.",
  other_account: "Das ist ein anderes Google-Konto als bei der Anmeldung. Wähle dasselbe Konto.",
  no_refresh_token: "Google hat keinen dauerhaften Zugriff erteilt. Entferne die App unter myaccount.google.com/connections und verbinde sie erneut.",
  internal: "Es ist ein Fehler aufgetreten. Ist das Supabase-Schema eingespielt? Details stehen im Server-Log.",
};

export const NOTICES: Record<string, string> = {
  disconnected: "Die Verbindung wurde getrennt und der Zugriff bei Google widerrufen.",
  disconnected_not_revoked:
    "Die Verbindung ist hier gelöscht, Google hat den Widerruf aber nicht bestätigt. Entferne die App zusätzlich unter myaccount.google.com/connections.",
};
