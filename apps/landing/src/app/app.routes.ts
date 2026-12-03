import { Routes } from '@angular/router';

export const routes: Routes = [
  { path: '', loadComponent: () => import('./pages/home/home.page').then(m => m.HomePage) },
  { path: 'about', loadComponent: () => import('./pages/about/about.page').then(m => m.AboutPage) },
  { path: 'how-it-works', loadComponent: () => import('./pages/how-it-works/how-it-works.page').then(m => m.HowItWorksPage) },
  { path: 'for-designers', loadComponent: () => import('./pages/for-designers/for-designers.page').then(m => m.ForDesignersPage) },
  { path: 'pricing', loadComponent: () => import('./pages/pricing/pricing.page').then(m => m.PricingPage) },
  { path: 'faq', loadComponent: () => import('./pages/faq/faq.page').then(m => m.FaqPage) },
  { path: 'contact', loadComponent: () => import('./pages/contact/contact.page').then(m => m.ContactPage) },
  { path: 'terms', loadComponent: () => import('./pages/terms/terms.page').then(m => m.TermsPage) },
  { path: 'privacy', loadComponent: () => import('./pages/privacy/privacy.page').then(m => m.PrivacyPage) },
  { path: 'delete-account', loadComponent: () => import('./pages/delete-account/delete-account.page').then(m => m.DeleteAccountPage) },

  // Linked from the API's emails. Prerendered as a neutral loading card; the
  // token in the query string is only read in the browser.
  { path: 'reset-password', loadComponent: () => import('./pages/reset-password/reset-password.page').then(m => m.ResetPasswordPage) },
  { path: 'verify-email', loadComponent: () => import('./pages/verify-email/verify-email.page').then(m => m.VerifyEmailPage) },

  // Paystack returns customers here; the page hands the reference to the app.
  { path: 'payment/callback', loadComponent: () => import('./pages/payment-callback/payment-callback.page').then(m => m.PaymentCallbackPage) },

  // Order emails link to /orders/<id>. /orders is prerendered as the shell
  // that vercel.json serves for every /orders/<id>.
  { path: 'orders', loadComponent: () => import('./pages/order/order.page').then(m => m.OrderPage) },
  { path: 'orders/:id', loadComponent: () => import('./pages/order/order.page').then(m => m.OrderPage) },

  // Unknown URLs. /404 is prerendered so vercel.json can serve it with a 404
  // status; the wildcard shows the same page after client-side navigation.
  { path: '404', loadComponent: () => import('./pages/not-found/not-found.page').then(m => m.NotFoundPage) },
  { path: '**', loadComponent: () => import('./pages/not-found/not-found.page').then(m => m.NotFoundPage) }
];
