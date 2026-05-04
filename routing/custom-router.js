// ~/.claude-code-router/custom-router.js
// 自定义路由：根据请求里的 model 名直接决定 provider
// - deepseek-* 系列 → deepseek 直连（你自己的 key，零差价）
// - claude-* 系列 → zhihui 中转站（你的中转 token）
// - 其他（背景/subagent 关键词） → deepseek-v4-flash 兜底

module.exports = async function router(req, config) {
  const model = (req.body && req.body.model) || '';

  // DeepSeek 系列（包括带 [1m] 后缀）→ DeepSeek 直连
  if (/^deepseek-/i.test(model)) {
    // 保留原始 model 名（含 [1m] 后缀），传给 DeepSeek
    return `deepseek,${model}`;
  }

  // Claude 系列 → zhihui 中转站
  if (/^claude-/i.test(model)) {
    // zhihui 没有 [1m] 渠道，自动剥掉
    const cleanModel = model.replace(/\[1m\]$/, '');
    return `zhihui,${cleanModel}`;
  }

  // 兜底：未知 model → DeepSeek-Flash（便宜安全）
  return 'deepseek,deepseek-v4-flash';
};
