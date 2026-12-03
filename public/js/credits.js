// Caption credits for bundled demonstration photos, rendered below each image.
// The full license and source table is in the locally hosted credits document.
// Ordinary uploaded photos retain their uploader's rights.
export function photoCredit(id){const family=id?.replace(/^CF-DEMO-/,'').replace(/-[LF]$/,'');return ({WALLET:'Auckland Museum · CC BY 4.0',ID:'Makarand Mane · CC0',KEYS:'Waldyrious · CC BY-SA 4.0',EARBUDS:'RuinDig / Yuki Uchida · CC BY 4.0',BACKPACK:'Djupsjo · CC BY-SA 4.0','NYLON-WALLET':'KVDP · public domain',POWERBANK:'Cybularny · CC0','HOUSE-KEY':'Schumi4ever · CC BY-SA 3.0'})[family]||'';}
