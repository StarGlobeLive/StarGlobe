/**
 * Lightweight UI translations (English, Dutch, French). Keys are the English UI strings, so a missing
 * entry falls back to English. Data text (mission names, vehicle IDs, flight narratives) stays as is.
 * Dutch is Belgian-neutral; French is standard.
 */
export type Lang = "en" | "nl" | "fr";

export const LANGS: { id: Lang; label: string }[] = [
  { id: "en", label: "English" },
  { id: "nl", label: "Nederlands" },
  { id: "fr", label: "Français" },
];

/** Locale used for dates and numbers in each language. */
export const LANG_LOCALE: Record<Lang, string> = { en: "en-GB", nl: "nl-BE", fr: "fr-BE" };

const STRINGS: Record<string, [string, string]> = {
  "No track to compare": ["Geen traject om te vergelijken", "Aucune trajectoire à comparer"],
  "This launch does not have an approximate ground track yet.": ["Deze lancering heeft nog geen benaderend grondspoor.", "Ce lancement n'a pas encore de trace au sol approximative."],
  "Likely visible from where you are": ["Waarschijnlijk zichtbaar vanaf jouw plek", "Probablement visible depuis chez vous"],
  "Possibly visible if the sky is clear": ["Mogelijk zichtbaar bij heldere hemel", "Peut-être visible si le ciel est dégagé"],
  "Unlikely to be visible from where you are": ["Waarschijnlijk niet zichtbaar vanaf jouw plek", "Peu de chances d'être visible depuis chez vous"],
  "The approximate ascent passes about {km} km from you. Plumes and the first-stage burn are often seen inside a few hundred kilometres.": ["De benaderende klim passeert op ongeveer {km} km van je. Pluimen en de brandfase van de eerste trap zijn vaak te zien binnen enkele honderden kilometers.", "L'ascension approximative passe à environ {km} km de vous. Les panaches et la combustion du premier étage se voient souvent à quelques centaines de kilomètres."],
  "The closest point on the approximate track is {km} km away. At {alt} km altitude the geometric horizon is about {horizon} km, so a bright upper stage could clear your local horizon.": ["Het dichtste punt van het benaderende traject ligt op {km} km. Op {alt} km hoogte ligt de geometrische horizon op ongeveer {horizon} km, dus een heldere bovenste trap kan boven jouw horizon uitkomen.", "Le point le plus proche de la trajectoire approximative est à {km} km. À {alt} km d'altitude, l'horizon géométrique est à environ {horizon} km : un étage supérieur brillant pourrait donc dépasser votre horizon."],
  "The approximate track stays about {km} km away, beyond the roughly {horizon} km horizon of this altitude.": ["Het benaderende traject blijft op ongeveer {km} km, voorbij de horizon van zo'n {horizon} km op deze hoogte.", "La trajectoire approximative reste à environ {km} km, au-delà de l'horizon d'environ {horizon} km à cette altitude."],
  "Notify me": ["Verwittig me", "M'avertir"],
  "Notifying": ["Melding aan", "Alerte activée"],
  "Suggested": ["Aanbevolen", "Suggéré"],
  "Starship flight: alerts suggested": ["Starship-vlucht: meldingen aanbevolen", "Vol Starship : alertes suggérées"],
  "Alerts unlock when the NET is down to the hour.": ["Meldingen worden beschikbaar zodra de NET tot op het uur vastligt.", "Les alertes se débloquent dès que la date NET est connue à l'heure près."],
  "LAUNCH DAY": ["LANCEERDAG", "JOUR DE LANCEMENT"],
  "T-24h · T-1h · T-10 min · liftoff": ["T-24u · T-1u · T-10 min · lancering", "T-24 h · T-1 h · T-10 min · décollage"],
  "Scrubbed. New NET {net}": ["Uitgesteld. Nieuwe NET {net}", "Reporté. Nouvelle date NET {net}"],
  "Countdown on hold": ["Aftelling gepauzeerd", "Compte à rebours suspendu"],
  "Go for launch": ["Go voor lancering", "Feu vert pour le lancement"],
  "Time to be confirmed": ["Tijdstip nog te bevestigen", "Heure à confirmer"],
  "Liftoff! Follow it live": ["Lancering! Volg het live", "Décollage ! Suivez-le en direct"],
  "Flight complete": ["Vlucht afgerond", "Vol terminé"],
  "{vehicle} from {pad}. Unofficial StarGlobe alert.": ["{vehicle} vanaf {pad}. Onofficiële StarGlobe-melding.", "{vehicle} depuis {pad}. Alerte StarGlobe non officielle."],
  "Browser notifications are blocked. The in-page banner still works.": ["Browsermeldingen zijn geblokkeerd. De banner op de pagina werkt nog wel.", "Les notifications du navigateur sont bloquées. La bannière de la page fonctionne toujours."],
  "Browser alerts fire while this page stays open.": ["Browsermeldingen werken zolang deze pagina open blijft.", "Les alertes du navigateur fonctionnent tant que cette page reste ouverte."],
  "{offsets}. Scheduled on this device: no account and no push server.": ["{offsets}. Ingepland op dit toestel: geen account en geen pushserver.", "{offsets}. Programmé sur cet appareil : sans compte ni serveur push."],
  "T-24 hours": ["T-24 uur", "T-24 heures"],
  "T-1 hour": ["T-1 uur", "T-1 heure"],
  "T-10 minutes": ["T-10 minuten", "T-10 minutes"],
  "Liftoff": ["Lancering", "Décollage"],
  "TBC": ["TBV", "À CONF."],
  "LIFTOFF": ["LANCERING", "DÉCOLLAGE"],
  "DONE": ["KLAAR", "TERMINÉ"],
  "CAN I SEE IT?": ["KAN IK HET ZIEN?", "PUIS-JE LE VOIR ?"],
  "From your spot: how visible, where to look and when. Location stays on this device.": ["Vanaf jouw plek: hoe zichtbaar, waar kijken en wanneer. Je locatie blijft op dit toestel.", "Depuis chez vous : visibilité, direction et moment. Votre position reste sur cet appareil."],
  "Use my location": ["Gebruik mijn locatie", "Utiliser ma position"],
  "Locating…": ["Locatie zoeken…", "Localisation…"],
  "Or pick a city": ["Of kies een stad", "Ou choisissez une ville"],
  "My location": ["Mijn locatie", "Ma position"],
  "Location permission was denied. Pick a city instead.": ["Toegang tot je locatie is geweigerd. Kies een stad.", "L'accès à la position a été refusé. Choisissez une ville."],
  "Location is not available here. Pick a city instead.": ["Locatie is hier niet beschikbaar. Kies een stad.", "La position n'est pas disponible ici. Choisissez une ville."],
  "From {place}": ["Vanaf {place}", "Depuis {place}"],
  "Look {compass}, {elevation}° above the horizon": ["Kijk naar {compass}, {elevation}° boven de horizon", "Regardez vers {compass}, à {elevation}° au-dessus de l'horizon"],
  "Look {compass}, just above the horizon": ["Kijk naar {compass}, net boven de horizon", "Regardez vers {compass}, juste au-dessus de l'horizon"],
  "Best moment around {time}": ["Beste moment rond {time}", "Meilleur moment vers {time}"],
  "Times follow the NET; the real window may shift.": ["Tijden volgen de NET; het echte venster kan verschuiven.", "Les heures suivent la date NET ; la fenêtre réelle peut changer."],
  "Closest approach about {km} km away": ["Dichtste nadering op ongeveer {km} km", "Point le plus proche à environ {km} km"],
  "The rocket stays below your horizon on this track.": ["Op dit traject blijft de raket onder jouw horizon.", "Sur cette trajectoire, la fusée reste sous votre horizon."],
  "Twilight 'jellyfish' likely: you are in darkness while the plume is lit by the sun high above.": ["Kans op een 'kwal' in de schemering: jij zit in het donker terwijl de pluim hoog boven je door de zon verlicht wordt.", "« Méduse » crépusculaire probable : vous êtes dans l'obscurité tandis que le panache est éclairé par le soleil très haut au-dessus."],
  "Some chance of a sunlit plume against a dark sky.": ["Enige kans op een door de zon verlichte pluim tegen een donkere hemel.", "Une certaine chance de voir un panache éclairé par le soleil sur un ciel sombre."],
  "No twilight 'jellyfish' effect expected for this time and place.": ["Geen 'kwal'-effect in de schemering verwacht voor dit tijdstip en deze plek.", "Pas d'effet « méduse » crépusculaire attendu à cette heure et à cet endroit."],
  "Daytime here: only a bright dot or contrail, if anything.": ["Hier is het overdag: hooguit een helder puntje of een condensspoor.", "Il fait jour ici : au mieux un point brillant ou une traînée."],
  "Likely visible": ["Waarschijnlijk zichtbaar", "Probablement visible"],
  "Possibly visible": ["Mogelijk zichtbaar", "Peut-être visible"],
  "Unlikely to be visible": ["Waarschijnlijk niet zichtbaar", "Peu de chances d'être visible"],
  "Show track and me on the globe": ["Toon traject en mijn positie op de wereldbol", "Afficher la trajectoire et ma position sur le globe"],
  "Sky map: the ring is the horizon, the centre is straight up": ["Hemelkaart: de ring is de horizon, het midden is recht boven je", "Carte du ciel : l'anneau est l'horizon, le centre est le zénith"],
  "Approximate ground track, not an official trajectory.": ["Benaderend grondspoor, geen officieel traject.", "Trace au sol approximative, pas une trajectoire officielle."],
  "Media": ["Media", "Médias"],
  "READINESS · FLIGHT {n}": ["GEREEDHEID · VLUCHT {n}", "PRÉPARATION · VOL {n}"],
  "{done} done · {pending} pending · {unknown} unknown": ["{done} klaar · {pending} nog te doen · {unknown} onbekend", "{done} faits · {pending} à venir · {unknown} inconnus"],
  "Checked {date}. Unofficial: readiness % is just the share of listed steps reported done, not a go/no-go.": ["Gecontroleerd op {date}. Onofficieel: het percentage is enkel het aandeel van de opgesomde stappen die als klaar gemeld zijn, geen go/no-go.", "Vérifié le {date}. Non officiel : le pourcentage indique seulement la part des étapes listées signalées comme terminées, ce n'est pas un go/no-go."],
  "VIEWING LOCATION · {city}": ["WAARNEMINGSLOCATIE · {city}", "LIEU D'OBSERVATION · {city}"],
  "Fresh satellite trains over {city}": ["Verse satelliettreinen boven {city}", "Trains de satellites récents au-dessus de {city}"],
  "Bright evening/morning ISS passes over {city}": ["Heldere ISS-overvluchten 's avonds en 's ochtends boven {city}", "Passages brillants de l'ISS le soir et le matin au-dessus de {city}"],
  "{mode} globe": ["Wereldbol: {mode}", "Globe : {mode}"],
  "swipe down or tap the globe to exit": ["veeg omlaag of tik op de wereldbol om af te sluiten", "glissez vers le bas ou touchez le globe pour quitter"],
  "Esc or tap the globe to exit": ["Esc of klik op de wereldbol om af te sluiten", "Échap ou cliquez sur le globe pour quitter"],
  "flight {n}": ["vlucht {n}", "vol {n}"],
  "Date pending": ["Datum nog niet bekend", "Date à confirmer"],
  "First half of {y}": ["Eerste helft van {y}", "Premier semestre {y}"],
  "Second half of {y}": ["Tweede helft van {y}", "Second semestre {y}"],
  "Fiscal year {y}": ["Boekjaar {y}", "Exercice {y}"],
  "Around the {y}s": ["Rond de jaren {y}", "Vers les années {y}"],
  "{done} of {total} milestones done": ["{done} van {total} mijlpalen klaar", "{done} étapes sur {total} terminées"],
  "Checked {date}": ["Gecontroleerd op {date}", "Vérifié le {date}"],
  "Link copied": ["Link gekopieerd", "Lien copié"],
  "Flight narratives and timelines: SpaceX mission pages. Dates, vehicles and status: Launch Library 2. Photos: Wikimedia Commons, credited per image. Unofficial fan project, not affiliated with SpaceX.": ["Vluchtverhalen en tijdlijnen: missiepagina's van SpaceX. Datums, raketten en status: Launch Library 2. Foto's: Wikimedia Commons, vermeld per foto. Onofficieel fanproject, niet verbonden aan SpaceX.", "Récits et chronologies des vols : pages mission de SpaceX. Dates, véhicules et statut : Launch Library 2. Photos : Wikimedia Commons, crédit par image. Projet de fan non officiel, sans lien avec SpaceX."],
  "Narratives and timelines: SpaceX mission pages. Dates and vehicles: Launch Library 2. Photos: Wikimedia Commons, credited per image.": ["Verhalen en tijdlijnen: missiepagina's van SpaceX. Datums en raketten: Launch Library 2. Foto's: Wikimedia Commons, vermeld per foto.", "Récits et chronologies : pages mission de SpaceX. Dates et véhicules : Launch Library 2. Photos : Wikimedia Commons, crédit par image."],
  "StarGlobe, live SpaceX launch globe": ["StarGlobe, live wereldbol met SpaceX-lanceringen", "StarGlobe, le globe des lancements SpaceX en direct"],
  "QR code that opens the StarGlobe app preview in Expo Go": ["QR-code die de StarGlobe-app opent in Expo Go", "QR code qui ouvre l'app StarGlobe dans Expo Go"],
  "Next": ["Volgende", "Suivant"],
  "Launches": ["Lanceringen", "Lancements"],
  "Starship": ["Starship", "Starship"],
  "Eng": ["Techniek", "Technique"],
  "News": ["Nieuws", "Actus"],
  "Alerts": ["Meldingen", "Alertes"],
  "More": ["Meer", "Plus"],
  "App": ["App", "App"],
  "Next launch": ["Volgende lancering", "Prochain lancement"],
  "Engineering Starship": ["Starship-techniek", "Technique Starship"],
  "Starship hub": ["Starship-hub", "Espace Starship"],
  "Engineering": ["Techniek", "Technique"],
  "Records": ["Records", "Records"],
  "Registry": ["Register", "Registre"],
  "Vehicles": ["Raketten", "Fusées"],
  "Embed": ["Insluiten", "Intégrer"],
  "Panel": ["Paneel", "Panneau"],
  "Get the app": ["Download de app", "Obtenir l'app"],
  "Close": ["Sluiten", "Fermer"],
  "Close panel": ["Paneel sluiten", "Fermer le panneau"],
  "Dismiss": ["Sluiten", "Ignorer"],
  "Close flight path": ["Vluchtpad sluiten", "Fermer la trajectoire"],
  "Close base info": ["Basisinfo sluiten", "Fermer la fiche de la base"],
  "Close the base list": ["Lijst met bases sluiten", "Fermer la liste des bases"],
  "Preview flight path": ["Vluchtpad bekijken", "Aperçu de la trajectoire"],
  "Show on globe": ["Toon op de wereldbol", "Voir sur le globe"],
  "Simulate live launch": ["Live lancering simuleren", "Simuler un lancement en direct"],
  "🚀 Simulate live launch": ["🚀 Live lancering simuleren", "🚀 Simuler un lancement en direct"],
  "Watch replay": ["Herhaling bekijken", "Revoir le vol"],
  "Replay": ["Herhaling", "Rediffusion"],
  "Replay on globe": ["Herhaling op de wereldbol", "Rejouer sur le globe"],
  "▶ Replay on globe": ["▶ Herhaling op de wereldbol", "▶ Rejouer sur le globe"],
  "Watch live": ["Live kijken", "Regarder en direct"],
  "▶ Watch live": ["▶ Live kijken", "▶ Regarder en direct"],
  "Watch the live webcast": ["Bekijk de livestream", "Regarder la diffusion en direct"],
  "Share": ["Delen", "Partager"],
  "Share launch": ["Lancering delen", "Partager le lancement"],
  "Play": ["Afspelen", "Lecture"],
  "Pause": ["Pauze", "Pause"],
  "Restart simulation": ["Simulatie herstarten", "Relancer la simulation"],
  "Exit live launch mode": ["Live-modus verlaten", "Quitter le mode direct"],
  "Zoom in": ["Inzoomen", "Zoom avant"],
  "Zoom out": ["Uitzoomen", "Zoom arrière"],
  "Auto": ["Auto", "Auto"],
  "Escape": ["Ontsnapping", "Évasion"],
  "On the pad": ["Op het platform", "Sur le pas de tir"],
  "Mission file": ["Missiedossier", "Fiche mission"],
  "Mission file →": ["Missiedossier →", "Fiche mission →"],
  "Open the next launch": ["Open de volgende lancering", "Ouvrir le prochain lancement"],
  "← All launches": ["← Alle lanceringen", "← Tous les lancements"],
  "← All Starship flights": ["← Alle Starship-vluchten", "← Tous les vols Starship"],
  "All Starship launches": ["Alle Starship-lanceringen", "Tous les lancements Starship"],
  "SpaceX launch archive →": ["SpaceX-lanceringsarchief →", "Archives des lancements SpaceX →"],
  "Pad": ["Platform", "Pas de tir"],
  "Rocket": ["Raket", "Fusée"],
  "Rockets": ["Raketten", "Fusées"],
  "Status": ["Status", "Statut"],
  "Orbit": ["Baan", "Orbite"],
  "Payload": ["Lading", "Charge utile"],
  "Customer": ["Klant", "Client"],
  "Booster": ["Booster", "Booster"],
  "Landing": ["Landing", "Atterrissage"],
  "Attempt": ["Poging", "Tentative"],
  "None": ["Geen", "Aucun"],
  "Type": ["Type", "Type"],
  "Site": ["Locatie", "Site"],
  "Webcast": ["Livestream", "Diffusion"],
  "Promise": ["Belofte", "Promesse"],
  "Upcoming": ["Gepland", "À venir"],
  "Recent": ["Recent", "Récents"],
  "UPCOMING": ["GEPLAND", "À VENIR"],
  "RECENT": ["RECENT", "RÉCENTS"],
  "UPCOMING LAUNCHES": ["GEPLANDE LANCERINGEN", "LANCEMENTS À VENIR"],
  "NEXT LAUNCH": ["VOLGENDE LANCERING", "PROCHAIN LANCEMENT"],
  "PREVIEW": ["VOORBEELD", "APERÇU"],
  "STARGLOBE TAKE": ["STARGLOBE-VISIE", "L'AVIS STARGLOBE"],
  "No upcoming launch is listed right now.": ["Er staat nu geen lancering gepland.", "Aucun lancement n'est prévu pour l'instant."],
  "No upcoming launch in the feed right now.": ["Er staat nu geen geplande lancering in de feed.", "Aucun lancement à venir dans le flux pour l'instant."],
  "No launches in the feed right now.": ["Er staan nu geen lanceringen in de feed.", "Aucun lancement dans le flux pour l'instant."],
  "No Starship flight has a NET in the feed right now.": ["Er staat nu geen Starship-vlucht met een NET-datum in de feed.", "Aucun vol Starship n'a de date NET dans le flux pour l'instant."],
  "The preview draws the planned path (approximate) from the pad, with landing zones. Unofficial fan project, not affiliated with SpaceX.": ["Het voorbeeld tekent het geplande pad (bij benadering) vanaf het platform, met landingszones. Onofficieel fanproject, niet verbonden aan SpaceX.", "L'aperçu trace la trajectoire prévue (approximative) depuis le pas de tir, avec les zones d'atterrissage. Projet de fan non officiel, sans lien avec SpaceX."],
  "Deep-space backdrop: Astrophotography © Wim Bocanete.": ["Achtergrond diepe ruimte: astrofotografie © Wim Bocanete.", "Fond du ciel profond : astrophotographie © Wim Bocanete."],
  "STARGLOBE · Unofficial fan project, not affiliated with SpaceX": ["STARGLOBE · Onofficieel fanproject, niet verbonden aan SpaceX", "STARGLOBE · Projet de fan non officiel, sans lien avec SpaceX"],
  "STARGLOBE · Unofficial fan project, not affiliated with SpaceX · Astrophotography © Wim Bocanete": ["STARGLOBE · Onofficieel fanproject, niet verbonden aan SpaceX · Astrofotografie © Wim Bocanete", "STARGLOBE · Projet de fan non officiel, sans lien avec SpaceX · Astrophotographie © Wim Bocanete"],
  "Illustrative replay, approximate data": ["Illustratieve herhaling, benaderende gegevens", "Rediffusion illustrative, données approximatives"],
  "Illustrative, approximate": ["Illustratief, bij benadering", "Illustratif, approximatif"],
  "Planned path, approximate": ["Gepland pad, bij benadering", "Trajectoire prévue, approximative"],
  "Planned path, approximate · swipe down or tap the globe to close": ["Gepland pad, bij benadering · veeg omlaag of tik op de wereldbol om te sluiten", "Trajectoire prévue, approximative · glissez vers le bas ou touchez le globe pour fermer"],
  "Demo flight · illustrative timeline": ["Demovlucht · illustratieve tijdlijn", "Vol de démo · chronologie illustrative"],
  "Synced to the scheduled T-0 · illustrative trajectory": ["Gesynchroniseerd met de geplande T-0 · illustratieve baan", "Synchronisé sur le T-0 prévu · trajectoire illustrative"],
  "Globe mode": ["Weergave", "Mode du globe"],
  "Realistic": ["Realistisch", "Réaliste"],
  "Holographic 3D": ["Holografisch 3D", "Holographique 3D"],
  "World Rocket Launch Sites": ["Lanceerbases wereldwijd", "Bases de lancement du monde"],
  "Latitude / longitude grid": ["Breedte-/lengtegraadraster", "Grille latitude / longitude"],
  "Show clouds": ["Wolken tonen", "Afficher les nuages"],
  "Hide clouds": ["Wolken verbergen", "Masquer les nuages"],
  "Show latitude and longitude grid": ["Breedte- en lengtegraden tonen", "Afficher la grille de latitude et longitude"],
  "Hide latitude and longitude grid": ["Breedte- en lengtegraden verbergen", "Masquer la grille de latitude et longitude"],
  "LOADING GLOBE": ["WERELDBOL LADEN", "CHARGEMENT DU GLOBE"],
  "ORBITAL LAUNCH BASES": ["ORBITALE LANCEERBASES", "BASES DE LANCEMENT ORBITAL"],
  "Browse all bases": ["Alle bases bekijken", "Voir toutes les bases"],
  "Major hubs": ["Grote lanceercentra", "Grands centres"],
  "Active & emerging bases": ["Actieve en opkomende bases", "Bases actives et émergentes"],
  "Major launch hub": ["Groot lanceercentrum", "Grand centre de lancement"],
  "Active launch base": ["Actieve lanceerbasis", "Base de lancement active"],
  "Small / emerging base": ["Kleine / opkomende basis", "Petite base / émergente"],
  "Launch company / entity": ["Lanceerbedrijf / organisatie", "Société / organisme de lancement"],
  "Launches per year": ["Lanceringen per jaar", "Lancements par an"],
  "Founded": ["Opgericht", "Fondée"],
  "First orbital launch": ["Eerste orbitale lancering", "Premier lancement orbital"],
  "Notable pads": ["Bekende platformen", "Pas de tir notables"],
  "✦ DID YOU KNOW": ["✦ WIST JE DAT", "✦ LE SAVIEZ-VOUS"],
  "Flights": ["Vluchten", "Vols"],
  "Hardware": ["Hardware", "Matériel"],
  "Sizes": ["Formaten", "Tailles"],
  "Events": ["Mijlpalen", "Étapes"],
  "Gallery": ["Galerij", "Galerie"],
  "Key events": ["Mijlpalen", "Étapes clés"],
  "UPCOMING STARSHIP": ["GEPLANDE STARSHIP-VLUCHTEN", "STARSHIP À VENIR"],
  "LAUNCH & SKY ALERTS": ["LANCEER- EN HEMELMELDINGEN", "ALERTES LANCEMENT ET CIEL"],
  "FLIGHTS": ["VLUCHTEN", "VOLS"],
  "SUCCESS": ["GESLAAGD", "RÉUSSI"],
  "PARTIAL": ["GEDEELTELIJK", "PARTIEL"],
  "FAILURE": ["MISLUKT", "ÉCHEC"],
  "Success": ["Geslaagd", "Réussi"],
  "Partial": ["Gedeeltelijk", "Partiel"],
  "Failure": ["Mislukt", "Échec"],
  "FLIGHT LOG": ["VLUCHTLOGBOEK", "JOURNAL DE VOL"],
  "FLIGHT LOG · EVERY FLIGHT TEST": ["VLUCHTLOGBOEK · ELKE TESTVLUCHT", "JOURNAL DE VOL · CHAQUE VOL D'ESSAI"],
  "KEY MOMENTS": ["SLEUTELMOMENTEN", "MOMENTS CLÉS"],
  "KEY EVENTS": ["MIJLPALEN", "ÉTAPES CLÉS"],
  "GALLERY": ["GALERIJ", "GALERIE"],
  "OBJECTIVES": ["DOELEN", "OBJECTIFS"],
  "FIRSTS & MILESTONES": ["PRIMEURS EN MIJLPALEN", "PREMIÈRES ET JALONS"],
  "FLIGHT TIMELINE (SPACEX)": ["VLUCHTTIJDLIJN (SPACEX)", "CHRONOLOGIE DU VOL (SPACEX)"],
  "WHAT HAPPENED (SPACEX ACCOUNT)": ["WAT ER GEBEURDE (VOLGENS SPACEX)", "CE QUI S'EST PASSÉ (RÉCIT SPACEX)"],
  "PHOTOS": ["FOTO'S", "PHOTOS"],
  "Replay path is illustrative (modelled ground track, long coasts compressed), not SpaceX trajectory data.": ["Het herhalingspad is illustratief (gemodelleerd grondspoor, lange vrije vlucht ingekort), geen trajectgegevens van SpaceX.", "La trajectoire rejouée est illustrative (trace au sol modélisée, longues phases balistiques compressées), pas des données de trajectoire SpaceX."],
  "Super Heavy": ["Super Heavy", "Super Heavy"],
  "Ships": ["Ships", "Ships"],
  "BOOSTERS": ["BOOSTERS", "BOOSTERS"],
  "SHIPS": ["SHIPS", "SHIPS"],
  "REFLOWN": ["HERGEBRUIKT", "RÉUTILISÉS"],
  "CATCHES": ["VANGSTEN", "CAPTURES"],
  "Prototype": ["Prototype", "Prototype"],
  "No flights": ["Geen vluchten", "Aucun vol"],
  "(unconfirmed)": ["(onbevestigd)", "(non confirmé)"],
  "TO SCALE": ["OP SCHAAL", "À L'ÉCHELLE"],
  "HEIGHT": ["HOOGTE", "HAUTEUR"],
  "LIFTOFF THRUST": ["STUWKRACHT BIJ LANCERING", "POUSSÉE AU DÉCOLLAGE"],
  "TO LEO": ["NAAR LEO", "EN ORBITE BASSE"],
  "Testing": ["Tests", "En test"],
  "Caught": ["Gevangen", "Capturé"],
  "Recovered": ["Geborgen", "Récupéré"],
  "On display": ["Tentoongesteld", "Exposé"],
  "Expended": ["Opgebruikt", "Consommé"],
  "Destroyed": ["Vernield", "Détruit"],
  "Scrapped": ["Gesloopt", "Démantelé"],
  "Splashdown": ["Landing in zee", "Amerrissage"],
  "Catch aborted": ["Vangst afgebroken", "Capture annulée"],
  "Lost": ["Verloren", "Perdu"],
  "Not separated": ["Niet gescheiden", "Non séparé"],
  "Date unknown": ["Datum onbekend", "Date inconnue"],
  "Hide milestones ▲": ["Mijlpalen verbergen ▲", "Masquer les étapes ▲"],
  "Show milestones ▼": ["Mijlpalen tonen ▼", "Afficher les étapes ▼"],
  "done": ["klaar", "fait"],
  "pending": ["nog te doen", "à venir"],
  "unknown": ["onbekend", "inconnu"],
  "Blueprints": ["Bouwtekeningen", "Plans"],
  "Specs": ["Specificaties", "Fiche technique"],
  "Engines": ["Motoren", "Moteurs"],
  "Timeline": ["Tijdlijn", "Chronologie"],
  "Updates": ["Updates", "Évolutions"],
  "BLOCK EVOLUTION": ["EVOLUTIE PER BLOCK", "ÉVOLUTION DES BLOCKS"],
  "RAPTOR GENERATIONS": ["RAPTOR-GENERATIES", "GÉNÉRATIONS DE RAPTOR"],
  "STACK CUTAWAY": ["DOORSNEDE VAN DE RAKET", "VUE EN COUPE"],
  "ENGINE LAYOUT": ["MOTORINDELING", "DISPOSITION DES MOTEURS"],
  "DEVELOPMENT STEPS": ["ONTWIKKELINGSSTAPPEN", "ÉTAPES DE DÉVELOPPEMENT"],
  "HARDWARE & SOFTWARE UPDATES PER FLIGHT": ["HARDWARE- EN SOFTWARE-UPDATES PER VLUCHT", "ÉVOLUTIONS MATÉRIELLES ET LOGICIELLES PAR VOL"],
  "Simplified illustrations drawn for StarGlobe, not to exact scale.": ["Vereenvoudigde illustraties voor StarGlobe, niet exact op schaal.", "Illustrations simplifiées réalisées pour StarGlobe, pas à l'échelle exacte."],
  "Raptor 3 thrust is SpaceX's 2024 target figure.": ["De stuwkracht van Raptor 3 is het streefcijfer van SpaceX uit 2024.", "La poussée du Raptor 3 est l'objectif annoncé par SpaceX en 2024."],
  "Specs: SpaceX Starship page. Earlier-block figures are approximate.": ["Specificaties: Starship-pagina van SpaceX. Cijfers van eerdere blocks zijn bij benadering.", "Caractéristiques : page Starship de SpaceX. Les chiffres des blocks précédents sont approximatifs."],
  "Each flight number links to its SpaceX mission page.": ["Elk vluchtnummer linkt naar de missiepagina van SpaceX.", "Chaque numéro de vol renvoie à la page mission de SpaceX."],
  "Tap a flight to open its SpaceX mission page.": ["Tik op een vlucht om de missiepagina van SpaceX te openen.", "Touchez un vol pour ouvrir sa page mission SpaceX."],
  "SpaceX": ["SpaceX", "SpaceX"],
  "Mars": ["Mars", "Mars"],
  "MISSION TO MARS": ["MISSIE NAAR MARS", "MISSION VERS MARS"],
  "Loading headlines…": ["Koppen laden…", "Chargement des titres…"],
  "News is unavailable right now.": ["Het nieuws is nu niet beschikbaar.", "Les actus sont indisponibles pour l'instant."],
  "No matching stories right now.": ["Er zijn nu geen passende berichten.", "Aucun article correspondant pour l'instant."],
  "No matching stories in the latest headlines.": ["Geen passende berichten in de laatste koppen.", "Aucun article correspondant dans les derniers titres."],
  "Headlines from the Spaceflight News API; stories open on the publisher's site.": ["Koppen via de Spaceflight News API; artikels openen op de site van de uitgever.", "Titres issus de la Spaceflight News API ; les articles s'ouvrent sur le site de l'éditeur."],
  "Starship launch alerts": ["Meldingen voor Starship-lanceringen", "Alertes de lancement Starship"],
  "T-1 hour and T-10 minutes, scheduled on this device. No account and no push server.": ["T-1 uur en T-10 minuten, ingepland op dit toestel. Geen account en geen pushserver.", "T-1 heure et T-10 minutes, programmées sur cet appareil. Sans compte ni serveur push."],
  "Every upcoming Starship with a precise NET gets both reminders. Turn a single flight off below.": ["Elke geplande Starship met een precieze NET krijgt beide herinneringen. Zet hieronder een vlucht apart uit.", "Chaque Starship à venir avec une date NET précise reçoit les deux rappels. Désactivez un vol ci-dessous."],
  "NET is too broad for a minute reminder.": ["De NET is te ruim voor een herinnering op de minuut.", "La date NET est trop vague pour un rappel à la minute."],
  "Local reminders stay on this phone. Nothing is sent to a server.": ["Lokale herinneringen blijven op deze telefoon. Er wordt niets naar een server gestuurd.", "Les rappels locaux restent sur ce téléphone. Rien n'est envoyé à un serveur."],
  "Notifications are off for StarGlobe. Enable them in system settings, then try the switch again.": ["Meldingen staan uit voor StarGlobe. Zet ze aan in de systeeminstellingen en probeer de schakelaar opnieuw.", "Les notifications sont désactivées pour StarGlobe. Activez-les dans les réglages système, puis réessayez."],
  "Notifications are off for StarGlobe. Enable them in system settings, then try again.": ["Meldingen staan uit voor StarGlobe. Zet ze aan in de systeeminstellingen en probeer opnieuw.", "Les notifications sont désactivées pour StarGlobe. Activez-les dans les réglages système, puis réessayez."],
  "Saved. A local alert is created when a Starship NET is down to the hour.": ["Opgeslagen. Er komt een lokale melding zodra een Starship-NET tot op het uur vastligt.", "Enregistré. Une alerte locale est créée dès que la date NET d'un Starship est connue à l'heure près."],
  "No reminders scheduled. Turn one on and it stays on this device.": ["Geen herinneringen ingepland. Zet er een aan en ze blijft op dit toestel.", "Aucun rappel programmé. Activez-en un, il restera sur cet appareil."],
  "Could not schedule local reminders on this device.": ["Lokale herinneringen konden niet worden ingepland op dit toestel.", "Impossible de programmer des rappels locaux sur cet appareil."],
  "Choices are saved on this device. iPhone and Android schedule the local alerts. This preview has no notification center.": ["Keuzes worden op dit toestel bewaard. iPhone en Android plannen de lokale meldingen. Deze preview heeft geen meldingscentrum.", "Les choix sont enregistrés sur cet appareil. iPhone et Android programment les alertes locales. Cet aperçu n'a pas de centre de notifications."],
  "Launch reminders": ["Lanceerherinneringen", "Rappels de lancement"],
  "SKY WATCHING · STARLINK & ISS": ["HEMEL KIJKEN · STARLINK & ISS", "OBSERVER LE CIEL · STARLINK & ISS"],
  "LOCAL PASS ALERTS": ["LOKALE OVERVLUCHTMELDINGEN", "ALERTES DE PASSAGE LOCALES"],
  "Local Starlink train pass alerts": ["Meldingen voor Starlink-treinen boven je", "Alertes de passage des trains Starlink"],
  "Bright ISS pass alerts": ["Meldingen voor heldere ISS-overvluchten", "Alertes de passages brillants de l'ISS"],
  "Viewing city": ["Waarnemingsstad", "Ville d'observation"],
  "Any other city…": ["Andere stad…", "Autre ville…"],
  "Use this city": ["Deze stad gebruiken", "Utiliser cette ville"],
  "Set": ["Instellen", "Définir"],
  "BEST TIME TO LOOK": ["BESTE KIJKMOMENT", "MEILLEUR MOMENT POUR OBSERVER"],
  "WHAT YOU'LL SEE": ["WAT JE ZIET", "CE QUE VOUS VERREZ"],
  "LOCAL ONLY": ["ALLEEN LOKAAL", "LOCAL UNIQUEMENT"],
  "Sky alerts are saved on this device; exact pass times come from the live trackers.": ["Hemelmeldingen worden op dit toestel bewaard; exacte overvluchttijden komen van de live trackers.", "Les alertes ciel sont enregistrées sur cet appareil ; les heures de passage exactes viennent des trackers en direct."],
  "Sky alerts are saved in this browser; exact pass times come from the live trackers. Starship launch reminders (T-1 h, T-10 min) live in the iPhone app's Alerts.": ["Hemelmeldingen worden in deze browser bewaard; exacte overvluchttijden komen van de live trackers. Herinneringen voor Starship-lanceringen (T-1 u, T-10 min) staan bij Meldingen in de iPhone-app.", "Les alertes ciel sont enregistrées dans ce navigateur ; les heures exactes viennent des trackers en direct. Les rappels de lancement Starship (T-1 h, T-10 min) se trouvent dans les Alertes de l'app iPhone."],
  "T-1 h and T-10 min for every Starship with a precise NET": ["T-1 u en T-10 min voor elke Starship met een precieze NET", "T-1 h et T-10 min pour chaque Starship avec une date NET précise"],
  "Get the StarGlobe app →": ["Download de StarGlobe-app →", "Obtenir l'app StarGlobe →"],
  "iPhone and Android, via Expo Go": ["iPhone en Android, via Expo Go", "iPhone et Android, via Expo Go"],
  "Scan the QR with your camera (or inside Expo Go), or tap the link below on your phone.": ["Scan de QR-code met je camera (of in Expo Go), of tik op je telefoon op de link hieronder.", "Scannez le QR code avec l'appareil photo (ou dans Expo Go), ou touchez le lien ci-dessous sur votre téléphone."],
  "Fully close Expo Go first if you opened an older version.": ["Sluit Expo Go eerst volledig af als je een oudere versie opende.", "Fermez d'abord complètement Expo Go si vous avez ouvert une version plus ancienne."],
  "Install": ["Installeren", "Installer"],
  "Sections": ["Rubrieken", "Rubriques"],
  "Language": ["Taal", "Langue"],
  "LANGUAGE": ["TAAL", "LANGUE"],
  "Automatic (device)": ["Automatisch (toestel)", "Automatique (appareil)"],
  "Automatic (browser)": ["Automatisch (browser)", "Automatique (navigateur)"],
  "SETTINGS": ["INSTELLINGEN", "RÉGLAGES"],
  "READINESS": ["GEREEDHEID", "PRÉPARATION"],
  "FLIGHT": ["VLUCHT", "VOL"],
  "Flight": ["Vlucht", "Vol"],
  "Block": ["Block", "Block"],
  "Send a screenshot of this screen. It shows the full message and stack.": ["Stuur een screenshot van dit scherm. Het toont het volledige bericht en de stack.", "Envoyez une capture de cet écran. Elle montre le message complet et la pile."],
};

/** Best UI language for a BCP-47 locale list (device or browser), English fallback. */
export function detectLang(locales: readonly (string | null | undefined)[] | string | null | undefined): Lang {
  const list = Array.isArray(locales) ? locales : [locales as string | null | undefined];
  for (const raw of list) {
    const code = (raw ?? "").toLowerCase().slice(0, 2);
    if (code === "nl" || code === "fr" || code === "en") return code;
  }
  return "en";
}

export function isLang(value: unknown): value is Lang {
  return value === "en" || value === "nl" || value === "fr";
}

/** Translate an English UI string; {name} placeholders are filled from vars. */
export function translate(lang: Lang, text: string, vars?: Record<string, string | number>): string {
  const entry = lang === "en" ? undefined : STRINGS[text];
  let out = entry ? entry[lang === "nl" ? 0 : 1] : text;
  if (vars) for (const [key, value] of Object.entries(vars)) out = out.split("{" + key + "}").join(String(value));
  return out;
}

export function hasTranslation(text: string): boolean {
  return text in STRINGS;
}

export const TRANSLATED_KEYS: readonly string[] = Object.keys(STRINGS);

let uiLang: Lang = "en";
const listeners = new Set<() => void>();

/** Current UI language (module state, set by the app shell). Server rendering stays English. */
export function getUiLang(): Lang {
  return uiLang;
}

export function setUiLang(lang: Lang): void {
  if (lang === uiLang) return;
  uiLang = lang;
  for (const fn of listeners) fn();
}

export function subscribeUiLang(fn: () => void): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

/** Translate into the current UI language. */
export function t(text: string, vars?: Record<string, string | number>): string {
  return translate(uiLang, text, vars);
}

/** Compass abbreviation (N, NNE, SW…) in the current UI language: Dutch O/Z, French O for west. */
export function localCompass(code: string): string {
  if (uiLang === "nl") return code.replace(/E/g, "O").replace(/S/g, "Z");
  if (uiLang === "fr") return code.replace(/W/g, "O");
  return code;
}

/** Date/number locale for the current UI language. */
export function uiLocale(): string {
  return LANG_LOCALE[uiLang];
}
