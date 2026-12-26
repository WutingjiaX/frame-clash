export const RAID=7;
export const raidBosses=[
 {name:'棱镜巨像',code:'PRISM',color:'#eaa1ff',hp:49000,scale:1,
  parts:['核心','左炮臂','右炮臂','折射冠','推进器'],skills:['散射光矛','双臂扇射','折射交叉火网','脉冲震荡'],
  tactic:'优先打掉折射冠，切断侧后方交叉火力。双臂可分别摧毁。'},
 {name:'灭城要塞',code:'BASTION',color:'#ffb962',hp:57000,scale:1.23,
  parts:['核心','左弹仓','右弹仓','环形炮台','推进器'],skills:['三联重炮','集束导弹雨','环形扫射','脉冲震荡'],
  tactic:'先拆两侧弹仓压制导弹雨，再破坏环形炮台。避开三联重炮的预警线。'}
];
export const raidMap=2;
export const raidSpec=c=>raidBosses[c.boss===1?1:0];
