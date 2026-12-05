import { AdvancedKeysPage } from '../features/advancedKeys/AdvancedKeysPage.tsx'
import { createHashRouter, Navigate } from 'react-router'
import { CustomKeysPage } from '../features/customKeys/CustomKeysPage.tsx'
import { KeyTestPage } from '../features/keyTest/KeyTestPage.tsx'
import { HomePage } from '../features/home/HomePage.tsx'
import { MacroPage } from '../features/macro/MacroPage.tsx'
import { SettingsPage } from '../features/settings/SettingsPage.tsx'
import { LightingPage } from '../features/lighting/LightingPage.tsx'
import { AppLayout } from './AppLayout.tsx'
import { RequireDevice } from './RequireDevice.tsx'
import { ROUTES } from './routes.ts'

export const router = createHashRouter([
  { path: ROUTES.home, element: <HomePage /> },
  { path: ROUTES.keyTest, element: <KeyTestPage /> },
  {
    element: (
      <RequireDevice>
        <AppLayout />
      </RequireDevice>
    ),
    children: [
      { path: ROUTES.customKeys, element: <CustomKeysPage /> },
      { path: ROUTES.lighting, element: <LightingPage /> },
      { path: ROUTES.macro, element: <MacroPage /> },
      { path: ROUTES.advancedKeys, element: <AdvancedKeysPage /> },
      { path: ROUTES.settings, element: <SettingsPage /> },
    ],
  },
  { path: '*', element: <Navigate to="/" replace /> },
])
