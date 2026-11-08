// Appearance variants share combat stats; age and clothes change the silhouette.
export const ZOMBIE_TYPES=Object.freeze({
  student:Object.freeze({name:'교복 감염자',skin:'#87917d',hair:'#141917',hairLight:'#232a26',shirt:'#9a9b90',coat:'#434c43',pants:'#333b35',scale:1,width:1,hairStyle:'short',outfit:'uniform'}),
  office:Object.freeze({name:'직장인 남성',skin:'#a6a996',hair:'#35322e',hairLight:'#49443c',shirt:'#bac1b9',coat:'#354452',pants:'#303944',scale:1.04,width:1.05,hairStyle:'parted',outfit:'suit',glasses:true}),
  commuter:Object.freeze({name:'여성 승객',skin:'#b0aa9c',hair:'#392827',hairLight:'#583e35',shirt:'#d0b995',coat:'#854d56',pants:'#343a46',scale:.96,width:.92,hairStyle:'ponytail',outfit:'coat',bag:true}),
  worker:Object.freeze({name:'작업복 남성',skin:'#9fa18a',hair:'#34332d',hairLight:'#4a483c',shirt:'#536a7b',coat:'#bca242',pants:'#405060',scale:1.03,width:1.16,hairStyle:'short',outfit:'vest',hardhat:true}),
  teen:Object.freeze({name:'후드 청소년',skin:'#a7ac97',hair:'#382d26',hairLight:'#5a4232',shirt:'#8dada4',coat:'#387b78',pants:'#424455',scale:.9,width:.94,hairStyle:'fringe',outfit:'hoodie',backpack:true}),
  child:Object.freeze({name:'줄무늬 옷 아이',skin:'#b2b09a',hair:'#302923',hairLight:'#594234',shirt:'#e1c77e',coat:'#bd7746',pants:'#576e80',scale:.73,width:.94,hairStyle:'pigtails',outfit:'striped',backpack:true}),
});
export const STATION_ZOMBIES=Object.freeze([
  {type:'worker',x:-18,z:-8.4},
  {type:'commuter',x:-12,z:-6.5},
  {type:'child',x:-7.8,z:-9.3},
  {type:'office',x:-3.8,z:-7},
  {type:'commuter',x:3.8,z:-7.6},
  {type:'teen',x:7.5,z:-9.4},
  {type:'worker',x:12,z:-5.8},
  {type:'child',x:18,z:-8.9},
].map(Object.freeze));
