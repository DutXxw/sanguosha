// F016 对局日志落盘:测试环境默认关闭(生产默认开,spec §What-3)。
// 防 server 全仓测试在 repo 下写 logs/games;显式验证落盘行为的用例
// (GameLogRecorder.test.ts)自行注入 tmpdir 覆盖本值。
process.env.SANGUOSHA_GAME_LOG_DIR = 'off';
