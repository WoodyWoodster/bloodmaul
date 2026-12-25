// Names on a public board. What isn't fit to print is kept here turned thirteen letters around, so
// that no one has to read it, and whoever picks one of these goes by "Someone" instead.
const turn = s => s.replace(/[a-z]/g, c => String.fromCharCode((c.charCodeAt(0) - 84) % 26 + 97)).split(' ');
const ANYWHERE = turn('avttre avttn snttbg xvxr puvax genaal jrgonpx ornare cnxv enturnq uvgyre urvyuvg anmv encvfg juber ovgpu shpx phag chffl cravf intvan qvyqb phzfyhg puvyqcbea crqbcu xvyylbhe xlfabj ergneq'), ALONE = new Set(turn('snt fcvp pbba tbbx xxx xlf encr encre pbpx qvpx fyhg cbea phz crqb nany fuvg wvmm gvg gvgf qlxr')), FINE = turn('pbpxcvg pbpxebnpu qvpxraf crnpbpx unapbpx gurencvfg ergneqnag cnxvfgna puvaxncva fphagubecr');
const LIKE = { 0: 'o', 1: 'i', 3: 'e', 4: 'a', 5: 's', 7: 't', 8: 'b', 9: 'g', '@': 'a', $: 's', '!': 'i', '|': 'i', '+': 't' };
export const decent = name => {
  const s = name.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[013457899@$!|+]/g, c => LIKE[c] ?? c);
  const one = w => w.replace(/(.)\1+/g, '$1'), words = s.split(/[^a-z]+/).filter(Boolean), all = words.join(''), bare = FINE.reduce((t, w) => t.replaceAll(w, ' '), all);
  const hit = t => ANYWHERE.some(w => t.includes(w) || one(t).includes(one(w)) && one(w).length > 3);
  return !(hit(bare) || words.some(w => ALONE.has(w) || ALONE.has(one(w))) || (words.length > 2 && words.every(w => w.length === 1) && ALONE.has(all)));
};
