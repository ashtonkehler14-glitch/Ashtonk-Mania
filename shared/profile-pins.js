// Shared by profile rendering, account sync and the server. Pins never enter ranking calculations.
export const PinnedScoreData = {
  LIMIT: 5,
  key(s) {
    if (!s || typeof s !== 'object') return '';
    return JSON.stringify([s.mapHash || s.key || [s.title,s.artist,s.version,s.keys].join('|'), Number(s.date)||0, Number(s.scoreStd ?? s.score)||0, Array.isArray(s.mods)?s.mods.join(','):'']);
  },
  clean(value) {
    const p=value && typeof value==='object'?value:{}, seen=new Set(), scores=[];
    const text=(v,n=160)=>typeof v==='string'?v.replace(/[\u0000-\u001f\u007f]/g,' ').slice(0,n):'';
    const num=(v,max=1e12)=>Number.isFinite(v)?Math.max(0,Math.min(max,v)):0;
    for(const s of (Array.isArray(p.scores)?p.scores:[]).slice(0,20)) {
      if (!s || typeof s!=='object' || !text(s.title) || !num(s.date) || s.imported || s.passed===false || s.grade==='F') continue;
      const x={title:text(s.title),artist:text(s.artist),version:text(s.version),creator:text(s.creator),mapHash:text(s.mapHash||s.key,80),date:num(s.date,1e15),
        score:num(s.scoreStd ?? s.score),maxCombo:Math.round(num(s.maxCombo)),accuracy:num(s.accuracy,1),grade:['X','XH','SS','SH','S','A','B','C','D'].includes(s.grade)?s.grade:'D',
        mods:(Array.isArray(s.mods)?s.mods:[]).slice(0,20).filter(v=>typeof v==='string').map(v=>text(v,30)),keys:Math.round(num(s.keys,18)),stars:num(s.stars,100),
        pp:num(s.pp,1e6),ranked:s.ranked===true,passed:true,counts:(Array.isArray(s.counts)?s.counts:[]).slice(0,6).map(v=>Math.round(num(v))),
        onlineId:Math.round(num(s.onlineId,2147483647)),onlineSetId:Math.round(num(s.onlineSetId,2147483647))};
      const key=this.key(x);if(seen.has(key))continue;seen.add(key);scores.push(x);if(scores.length===this.LIMIT)break;
    }
    return {updated:Number.isSafeInteger(p.updated)&&p.updated>=0?p.updated:0,scores};
  },
  latest(prev,next) { return this.clean((prev?.updated||0)>=(next?.updated||0)?prev:next); },
};
