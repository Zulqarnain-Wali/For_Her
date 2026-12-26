// config.js — the ONLY file you edit for setup
// The publishable key is designed to be public. Row Level Security protects your data.
// NEVER put the secret / service_role key in this file or any client code.

window.FORYOU_CONFIG = {
  supabaseUrl:     'https://relfevmlxpgryjykjmpl.supabase.co',
  supabaseAnonKey: 'sb_publishable_dYCqyihqODjwPfeDaIK4eA_y70eV9oF',
  storageBucket:   'letter-assets',

  // Used only when there is no ?l=slug in the URL (the /demo experience)
  demo: {
    herName:     'Aria',
    yourName:    'yours',
    anniversary: '2024-02-14',
    theme:       'a',
    letter:
      "I'm not very good at saying this out loud, so I made you something " +
      "instead. A small place with soft light, where I could put every " +
      "feeling I've been carrying around.\n\n" +
      "You make ordinary things feel like events. A message. A doorway. " +
      "The second before you laugh. I notice all of it. I keep all of it.\n\n" +
      "If you ever wonder whether you are loved — come back here. Scroll " +
      "slowly. It's all true, and it's all yours.",
    photos: [],
    audio:  null,
    slug:   null
  }
};