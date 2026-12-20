import type { library } from './library';

type Guide = {
  shots: [string, string, string, string];
  steps: [string, string][];
};

export const guides = {
  fps: {
    zh: {
      shots: ['突破 · 小队夺点', '东岬港上空', '跨轨天桥 · AWP 狙击', '爆破 · B 区手枪守点'],
      steps: [
        [
          '选一场战斗',
          '想熟悉地图，可以先打团队竞技。突破和爆破各有攻守目标，16 对 16 的占领战则要在三处据点之间调动。',
        ],
        [
          '在武器库配装',
          '出发前打开武器库，检查三个装备槽，试试不同的配件。进场后用 WASD 移动，移动鼠标观察，按 H 可在大厅查看操作指南。',
        ],
        [
          '读懂东岬港',
          '转运大厅的地面掩体适合短距离推进。遇到正面僵持，找楼梯上二层回廊，观察队友的位置，再决定绕侧还是回防。',
        ],
      ],
    },
    en: {
      shots: ['Breakthrough · Taking the objective', 'Above East Cape', 'AWP on the rail overpass', 'Bomb mode · Holding B with a pistol'],
      steps: [
        [
          'Choose a battle',
          'Learn the harbour in Team Deathmatch. Attack or defend in Breakthrough and Bomb mode, or rotate between three objectives in 16v16 Conquest.',
        ],
        [
          'Pack a loadout',
          'Check the three slots in the armoury and try different attachments. Press H in the lobby for controls. Move with WASD and look around with the mouse.',
        ],
        [
          'Find another angle',
          'Cross the transit hall from cover to cover. If your squad stalls, take a staircase to the upper gallery. Check where your teammates are before flanking or falling back.',
        ],
      ],
    },
  },
  villa: {
    zh: {
      shots: ['傍晚回家', '草坪上的伙伴', '茶席上出汤', '壁炉边的小憩'],
      steps: [
        [
          '去草坪上打个招呼',
          '点击画面后用鼠标环顾，按 WASD 走到宠物身旁，跟着提示喂食。手机上用左侧摇杆行走，拖动右侧转身。',
        ],
        [
          '泡一壶茶',
          '到茶室的柜子前选茶，回到茶席泡茶、出汤，再坐下慢慢品尝。客厅里也有茶台，点燃壁炉就能窝进沙发看火。',
        ],
        [
          '出门兜一圈',
          '张雪 820RR 停在正门外的宠物草坪旁，车库里还有五辆汽车。靠近按 E 上车，W 加速，A 和 D 转向，S 刹车，空格急刹。',
        ],
      ],
    },
    en: {
      shots: ['Coming home at dusk', 'Friends on the lawn', 'Pouring the tea', 'A fireside nap'],
      steps: [
        [
          'Say hello on the lawn',
          'Click to look around with the mouse. Walk up to your pets with WASD and follow the prompt to feed them. On a touchscreen, move with the left stick and drag on the right to turn.',
        ],
        [
          'Brew a pot of tea',
          'Choose leaves from the tea room cabinet, then brew and pour at the table. Take a seat to sip your tea. In the living room you can light the fire and settle into the sofa.',
        ],
        [
          'Go for a spin',
          'Find the ZXMOTO 820RR by the pet lawn outside the front door or choose one of five cars in the garage. Press E to get on board. W accelerates, A and D steer, S brakes and Space stops you faster.',
        ],
      ],
    },
  },
  reality: {
    zh: {
      shots: ['新加坡 · 179 路双层巴士', '新加坡 · 滨海湾花园', '深圳 · 坂田黄昏', '深圳 · 驾驶舱视角'],
      steps: [
        [
          '选一座城市',
          '在深圳坂田和新加坡之间切换，再按 Enter 出发。两座城市分别保存行程，下次可以接着上一次停车的位置继续。',
        ],
        [
          '自己开一段',
          '按 M 看地图，按 K 选择停车场。提前观察路口和信号灯，自己控制刹车。驶近车位时先摆正车身，再慢慢倒入。',
        ],
        [
          '换乘 79 路',
          '在新加坡文礼找到 B4 站位，按 5 查看线路并选择 79 路。沿队列靠近车门，等车辆停稳后按 F 上车，到站再下车步行。',
        ],
      ],
    },
    en: {
      shots: ['Singapore · Service 179', 'Singapore · Gardens by the Bay', 'Shenzhen · Bantian at dusk', 'Shenzhen · Driver’s view'],
      steps: [
        [
          'Pick a city',
          'Choose Bantian in Shenzhen or Singapore and press Enter. Each city remembers your last journey separately, so you can return to where you parked.',
        ],
        [
          'Drive and park',
          'Press M for the map and K to pick a car park. Watch the signals and brake for the junction yourself. Line up your car and ease backwards into a space.',
        ],
        [
          'Catch the 79',
          'Find bay B4 at Boon Lay in Singapore. Press 5 to select route 79. Follow the queue to the doors and press F to board once the bus has stopped. Get off and continue on foot.',
        ],
      ],
    },
  },
  utopia: {
    zh: {
      shots: ['晴屿湾全景', '海风咖啡的早晨', '海滨过山车前排', '落日列车'],
      steps: [
        [
          '规划第一条街',
          '从现成的晴屿湾开始，或新建一座城市。先把道路接到地块旁，再安排建筑。按 G 打开图鉴，查找地块，试着换一种建筑外观。',
        ],
        [
          '跟着早餐走',
          '在城市看板打开早餐配送，挑一趟班次，看冷链车在哪里靠边、何时搬箱。再到咖啡馆看看排队的人和当天的订单。',
        ],
        [
          '把视角放低',
          '点选居民、车辆或列车，再选择跟随。你可以坐在桥边看车流，也可以搭上渡轮。按 H 收起界面，等海湾的灯一盏盏亮起。',
        ],
      ],
    },
    en: {
      shots: ['Qingyu Bay from above', 'Morning at Sea Breeze Café', 'Front row on the seaside coaster', 'Sunset express'],
      steps: [
        [
          'Plan a street',
          'Start with the existing bay or build a new city. Connect a road to a plot before placing a building. Press G to browse the catalogue, find a lot and try a different façade.',
        ],
        [
          'Trace a breakfast order',
          'Open breakfast deliveries on the city board. Pick a run, watch where the refrigerated truck pulls up and see the crates change hands. Check the café queue and orders.',
        ],
        [
          'Come down to street level',
          'Select a resident, vehicle or train and follow it through town. Watch traffic by the bridge or ride the ferry. Press H to hide the interface as the lights come on.',
        ],
      ],
    },
  },
  snooker: {
    zh: {
      shots: ['比赛馆全景', '私人包间 · 贴杆瞄准', '俯视练习 · 进袋提示', '经典对局 · 147 回放'],
      steps: [
        [
          '先摆一盘球',
          '在菜单里打开练习模式。从一整盘红球、排成直线的球或最后六颗彩球开始。拖动球改变位置，用撤销重试同一杆。',
        ],
        [
          '瞄准与出杆',
          '移动鼠标瞄准，沿球杆向后拖再松开。也可以用左右键微调方向，上下键调力度，按空格出杆。触屏上可用力度滑块和出杆按钮。',
        ],
        [
          '想好下一杆',
          '拖动白球控件改变击球点，观察母球落位。对局中先打红球，再选彩球。清完红球和最后一颗自选彩球后，按黄、绿、棕、蓝、粉、黑收台。',
        ],
      ],
    },
    en: {
      shots: ['Tournament arena', 'Private room · Cue view', 'Overhead practice · Pot guide', 'Classic match · 147 replay'],
      steps: [
        [
          'Set up a practice rack',
          'Open practice in the menu. Start with a full rack, a line-up or the six colours. Drag balls into place and undo a shot to play it again.',
        ],
        [
          'Aim and strike',
          'Aim with the mouse, pull back along the cue and release. Or use left and right for aim, up and down for power and Space to strike. Touch players can use the power slider and strike button.',
        ],
        [
          'Plan the next shot',
          'Drag the cue-ball control to add spin. Alternate reds and colours. After the final red and a colour, clear yellow, green, brown, blue, pink and black in order.',
        ],
      ],
    },
  },
  poker: {
    zh: {
      shots: ['十人桌，红桃同花听牌', '转牌圈，跟注 335 还是弃牌？', '独赢率与下一张牌的提升机会', '河牌翻出 A，两副葫芦摊牌'],
      steps: [
        [
          '开一桌牌',
          '在牌桌设置里选择 2 至 10 个座位、起始筹码、手数和电脑难度。每人先拿两张底牌，留意庄家按钮和大小盲注的位置。',
        ],
        [
          '观察公共牌',
          '翻牌圈亮出三张公共牌，转牌和河牌各补一张。每轮观察对手的动作，按 C 过牌或跟注，按 R 下注或加注，按 F 弃牌。全下前还会再次确认。',
        ],
        [
          '看懂摊牌',
          '从两张底牌和五张公共牌中选出最强的五张牌。摊牌时对照双方的牌型和底池结算，看看哪一张公共牌改变了领先者。',
        ],
      ],
    },
    en: {
      shots: ['A heart flush draw at a table of ten', 'Call 335 or fold on the turn?', 'Win probability and cards that improve your hand', 'An ace on the river and two full houses'],
      steps: [
        [
          'Set the table',
          'Pick 2–10 seats, a starting stack, a hand limit and AI difficulty. You start with two private cards. Note the dealer button and both blinds.',
        ],
        [
          'Read the board',
          'Three cards arrive on the flop and one each on the turn and river. Press C to check or call, R to bet or raise and F to fold. Going all-in takes a separate confirmation.',
        ],
        [
          'Review the showdown',
          'Make the strongest five-card hand from the two private cards and five shared cards. Compare the hands and the pot at showdown to see which card changed the lead.',
        ],
      ],
    },
  },
  fortune: {
    zh: {
      shots: ['指针停在皇家蓝宝石', '刮开第一格', '猜正好 7', '身家里程碑'],
      steps: [
        [
          '打开宝石秘匣',
          '初始虚拟余额为 $1,000，每日签到可领 $2,000。点一下箱子，等指针下的宝石停稳。开箱的基础票价为 $50。',
        ],
        [
          '刮票或猜点数',
          '花 $20 刮开三格奖券，或花 $30 猜两颗骰子的点数和。调整倍率会同时改变票价和奖金，余额必须够付整张票。',
        ],
        [
          '点亮七枚勋章',
          '在财富中心查看购买力，在成就墙查看净值曲线。身家首次达到每档目标时，可获得该档金额 5% 的游戏奖励。',
        ],
      ],
    },
    en: {
      shots: ['The reel stops on a royal sapphire', 'Revealing the first panel', 'Rolling for seven', 'Wealth milestones'],
      steps: [
        [
          'Open the Gem Vault',
          'Start with $1,000 in virtual funds and claim $2,000 each day. Tap the vault and watch the gem reel slow to a stop. A base ticket costs $50.',
        ],
        [
          'Scratch or roll',
          'Reveal three panels for $20 or call the sum of two dice for $30. A multiplier scales both the ticket price and the prize. Your balance must cover the full ticket.',
        ],
        [
          'Light up seven medals',
          'Check your purchasing power in the Wealth Center and track your balance on the achievement wall. Each new milestone awards 5% of its target in game funds.',
        ],
      ],
    },
  },
} satisfies Record<(typeof library)[number][0], Record<'zh' | 'en', Guide>>;
