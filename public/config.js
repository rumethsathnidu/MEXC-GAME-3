// Edit these values before launching. Leave postUrl empty for practice mode.
globalThis.CAMPAIGN = {
  profile: 'MEXC_BD',
  postUrl: 'https://x.com/MEXC_BD/status/2135237473232200156',
  hashtag: 'MEXCSantasSprint'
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
