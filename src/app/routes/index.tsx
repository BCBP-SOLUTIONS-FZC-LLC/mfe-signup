import { BrowserRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom'
import { SignupPage } from '../../presentation/pages/SignupPage'
import { SignupLayout } from '../layouts/SignupLayout'

/** Any other extension-less path goes to `/`, keeping the query (LLD §4.2). */
function ToRoot() {
  const { search } = useLocation()
  return <Navigate to={{ pathname: '/', search }} replace />
}

export function SignupRoutes() {
  return (
    <BrowserRouter>
      <SignupLayout>
        <Routes>
          <Route path="/" element={<SignupPage />} />
          <Route path="*" element={<ToRoot />} />
        </Routes>
      </SignupLayout>
    </BrowserRouter>
  )
}
