import { app, Menu, type MenuItemConstructorOptions } from 'electron'
import type { Messages } from '@shared/i18n'

/**
 * 根据当前语言构建并设置应用菜单。
 * 自定义「设置」「检查更新」项的文案随语言本地化；点击分别触发 onOpenSettings / onCheckUpdate。
 */
export function applyApplicationMenu(
  messages: Messages,
  onOpenSettings: () => void,
  onCheckUpdate: () => void
): void {
  const isMac = process.platform === 'darwin'

  const settingsItem: MenuItemConstructorOptions = {
    label: messages.menu.settings,
    accelerator: 'CmdOrCtrl+,',
    click: () => onOpenSettings()
  }

  // dev 模式禁用（spec「开发模式不检查」）；打包环境点击后由渲染层发起手动检查并提示结果
  const checkUpdateItem: MenuItemConstructorOptions = {
    label: messages.menu.checkUpdate,
    enabled: app.isPackaged,
    click: () => onCheckUpdate()
  }

  const template: MenuItemConstructorOptions[] = []

  if (isMac) {
    template.push({
      label: app.name,
      submenu: [
        { role: 'about' },
        { type: 'separator' },
        settingsItem,
        checkUpdateItem,
        { type: 'separator' },
        { role: 'hide' },
        { role: 'hideOthers' },
        { role: 'unhide' },
        { type: 'separator' },
        { role: 'quit' }
      ]
    })
  } else {
    template.push({
      label: app.name,
      submenu: [settingsItem, checkUpdateItem, { type: 'separator' }, { role: 'quit' }]
    })
  }

  // 标准编辑菜单（复制 / 粘贴等由 Electron 提供并随系统语言本地化）
  template.push({ role: 'editMenu' })

  // 标准视图菜单（含「切换开发者工具」及 F12 / Cmd+Opt+I 快捷键，由 Electron 本地化）
  template.push({ role: 'viewMenu' })

  Menu.setApplicationMenu(Menu.buildFromTemplate(template))
}
