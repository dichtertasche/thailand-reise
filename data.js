// ============================================================
//  Reisedaten. Neue Orte unter "stops", neue Einträge unter "entries".
//  Fotos kommen in den Ordner photos/ und werden hier verlinkt.
// ============================================================
window.TRIP = {
  title: "Thailand",
  travelers: "Maiky & Ben",
  subtitle: "Unsere Reise, Tag für Tag",
  start: "2026-12-16",

  // Flug: Abflug Wien und (geschätzte) Ankunft Bangkok, mit Zeitzone
  flight: { depart: "2026-12-16T14:45:00+01:00", arrive: "2026-12-17T07:00:00+07:00", from: "vie", via: "dxb", to: "bkk" },

  // Kommentare & Reaktionen (Supabase: Project URL + anon/publishable key)
  supabase: { url: "https://mziolikwzqtkohirojtm.supabase.co", key: "sb_publishable_cA7UmNpyYOlDA66w7JHXVA_rOtPLkRz" },

  // Route in Reihenfolge. type: "flight" = Flugbogen, "ground" = gerade Linie
  stops: [
    { id: "vie", name: "Wien", country: "Österreich", lat: 48.1103, lng: 16.5697, date: "2026-12-16", tz: "Europe/Vienna" },
    { id: "dxb", name: "Dubai", country: "VAE", lat: 25.2532, lng: 55.3657, date: "2026-12-16", via: true, type: "flight", tz: "Asia/Dubai" },
    { id: "bkk", name: "Bangkok", country: "Thailand", lat: 13.7563, lng: 100.5018, date: "2026-12-17", type: "flight", tz: "Asia/Bangkok" }
  ],

  // Neueste Einträge zuerst oder zuletzt, egal: es wird nach Datum sortiert.
  entries: [
    {
      id: "los-gehts",
      date: "2026-12-16T14:45",
      place: "Flughafen Wien",
      stop: "vie",
      title: "Es geht los!",
      text: "Rucksäcke gepackt, Pässe dabei, Flug um 14:45 über Dubai nach Bangkok. Hier halten wir euch ab jetzt am Laufenden: mit Fotos, Geschichten und allem, was uns so passiert.",
      photos: []
    }
  ]
};
