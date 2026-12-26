import('ENTRY').catch((error) => {
  console.error(error);
  const panel = document.getElementById('loading');
  if (!panel) return;
  panel.textContent = '连接中断，未能下载游戏。';
  const again = document.createElement('button');
  again.textContent = '重新连接';
  again.onclick = () => location.reload();
  panel.appendChild(again);
});
