import {
  AppstoreOutlined,
  BulbOutlined,
  CodeOutlined,
  ControlOutlined,
  SettingOutlined,
} from '@ant-design/icons'
import { Layout, Menu } from 'antd'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Outlet, useLocation, useNavigate } from 'react-router'
import { BackupReminder } from '../features/backup/BackupReminder.tsx'
import { DeviceHeader } from '../features/device/DeviceHeader.tsx'
import { ROUTES } from './routes.ts'
import './layout.css'

const NAV_ITEMS = [
  { key: ROUTES.customKeys, icon: <AppstoreOutlined />, label: 'nav.customKeys' },
  { key: ROUTES.lighting, icon: <BulbOutlined />, label: 'nav.lighting' },
  { key: ROUTES.macro, icon: <CodeOutlined />, label: 'nav.macro' },
  { key: ROUTES.advancedKeys, icon: <ControlOutlined />, label: 'nav.advancedKeys' },
  { key: ROUTES.settings, icon: <SettingOutlined />, label: 'nav.settings' },
] as const

export function AppLayout() {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const { pathname } = useLocation()
  // lg 미만에서는 메뉴를 아이콘만 보이게 접어 본문 폭을 확보한다
  const [collapsed, setCollapsed] = useState(false)

  return (
    <Layout className="app-layout">
      <Layout.Sider
        width={200}
        collapsedWidth={64}
        breakpoint="lg"
        collapsed={collapsed}
        onBreakpoint={setCollapsed}
        className="app-sider"
        theme="light"
      >
        <div className={collapsed ? 'app-brand app-brand-collapsed' : 'app-brand'}>
          {collapsed ? 'N87' : t('app.title')}
        </div>
        <Menu
          mode="inline"
          selectedKeys={[pathname]}
          items={NAV_ITEMS.map((item) => ({ key: item.key, icon: item.icon, label: t(item.label) }))}
          onClick={({ key }) => navigate(key)}
        />
      </Layout.Sider>
      <Layout>
        <DeviceHeader />
        <Layout.Content className="app-content">
          <Outlet />
        </Layout.Content>
      </Layout>
      <BackupReminder />
    </Layout>
  )
}
