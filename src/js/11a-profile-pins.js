const ProfilePins = {
  state() { return PinnedScoreData.clean(ProfileManager.profile?.pins); },
  has(s) { return this.state().scores.some(x=>PinnedScoreData.key(x)===PinnedScoreData.key(s)); },
  canPin(s) { return !!s && !s.imported && s.passed!==false && s.grade!=='F'; },
  async toggle(s) {
    const state=this.state(), key=PinnedScoreData.key(s), index=state.scores.findIndex(x=>PinnedScoreData.key(x)===key);
    if(index>=0)state.scores.splice(index,1);
    else {
      if(!this.canPin(s))return;
      if(state.scores.length>=PinnedScoreData.LIMIT){Toast.show('Pinned scores full','Unpin a score first. You can pin up to five.');return;}
      const local=ScoreManager.scores.find(x=>PinnedScoreData.key(x)===key);
      if(!s.remote && !local)return;
      const source=local || s;
      const map=BeatmapManager.mapByHash(source.mapHash),set=map && BeatmapManager.setById.get(map.setId);
      const pin=PinnedScoreData.clean({scores:[{...source,pp:local?ScoreManager.ppOf(local):source.pp,ranked:local?ScoreManager.isRanked(local):source.ranked,
        onlineId:map?.onlineId||source.onlineId,onlineSetId:set?.onlineId||source.onlineSetId}]}).scores[0];
      if(!pin)return;state.scores.push(pin);
    }
    const previous=ProfileManager.profile.pins;
    state.updated=Math.max(Date.now(),state.updated+1);ProfileManager.profile.pins=state;
    try{await ProfileManager.save();}catch(error){ProfileManager.profile.pins=previous;throw error;}Toast.show(index>=0?'Score unpinned':'Score pinned',index>=0?'Removed from your pinned scores.':'Shown at the top of your profile.');
  },
  button(s, cls='pf-pin') {
    const pinned=this.has(s),label=pinned?'Unpin score':'Pin score';
    return h('button.'+cls,{type:'button',title:label,'aria-label':label,'aria-pressed':String(pinned),onclick:async e=>{
      e.preventDefault();e.stopPropagation();UISounds.click();const button=e.currentTarget;button.disabled=true;
      try{await this.toggle(s);const on=this.has(s);button.setAttribute('aria-pressed',String(on));button.setAttribute('aria-label',on?'Unpin score':'Pin score');button.title=on?'Unpin score':'Pin score';}
      catch(error){Toast.err('Could not save pin',friendlyError(error));}finally{button.disabled=false;}
    }},icon('pin'));
  },
};
