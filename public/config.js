// Edit these values before launching. Leave postUrl empty for practice mode.
globalThis.CAMPAIGN = {
  profile: 'MEXC_BD',
  postUrl: 'https://x.com/MEXC_BD/status/2135237473232200156',
  hashtag: 'MEXCSantasSprint'
};

// Use the same rules before starting a run and before saving its card.
globalThis.ENTRY = {
  validName: name => typeof name==='string' && name.length<=32 &&
    /[^\s\p{Cf}]/u.test(name) && !/[\p{Cc}\p{Cs}\u2028-\u202E\u2066-\u2069]/u.test(name),
  validHandle: handle => typeof handle==='string' && /^\w{1,15}$/.test(handle),
  validId: id => typeof id==='string' &&
    /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(id),
  maxPhotoLength: 640000
};

// The game and the Worker use the same course timing, in seconds.
globalThis.COURSE = {
  // Each row lists the blocked lanes. Campaign runs randomize their positions.
  practiceLanes: [
    [0], [1], [-1], [0,1], [-1], [-1,1], [0], [-1,0], [1], [-1],
    [-1,1], [0], [0,1], [-1], [-1,0], [1], [-1,1], [0], [0,1], [0]
  ],
  get treeCount(){return this.practiceLanes.flat().length},
  arrival: i => 2.3 + 1.82*i,
  deliveryTime: 2.35
};
