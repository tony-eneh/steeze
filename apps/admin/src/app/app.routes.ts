import { Routes } from '@angular/router';
import { authGuard } from './core/guards/auth.guard';

export const routes: Routes = [
	{
		path: 'login',
		title: 'Sign in | Steeze Admin',
		loadComponent: () =>
			import('./features/auth/login/login.component').then(
				(m) => m.LoginComponent,
			),
	},
	{
		path: '',
		loadComponent: () =>
			import('./shared/components/layout/layout.component').then(
				(m) => m.LayoutComponent,
			),
		canActivate: [authGuard],
		canActivateChild: [authGuard],
		children: [
			{
				path: 'dashboard',
				title: 'Dashboard | Steeze Admin',
				loadComponent: () =>
					import('./features/dashboard/dashboard.component').then(
						(m) => m.DashboardComponent,
					),
			},
			{
				path: 'orders',
				title: 'Orders | Steeze Admin',
				loadComponent: () =>
					import('./features/orders/orders.component').then(
						(m) => m.OrdersComponent,
					),
			},
			{
				path: 'orders/:id',
				title: 'Order | Steeze Admin',
				loadComponent: () =>
					import('./features/orders/order-detail/order-detail.component').then(
						(m) => m.OrderDetailComponent,
					),
			},
			{
				path: 'returns',
				title: 'Returns | Steeze Admin',
				loadComponent: () =>
					import('./features/returns/returns.component').then(
						(m) => m.ReturnsComponent,
					),
			},
			{
				path: 'payments',
				title: 'Payments | Steeze Admin',
				loadComponent: () =>
					import('./features/payments/payments.component').then(
						(m) => m.PaymentsComponent,
					),
			},
			{
				path: 'payouts',
				title: 'Payouts | Steeze Admin',
				loadComponent: () =>
					import('./features/payouts/payouts.component').then(
						(m) => m.PayoutsComponent,
					),
			},
			{
				path: 'designers',
				title: 'Designers | Steeze Admin',
				loadComponent: () =>
					import('./features/designers/designers.component').then(
						(m) => m.DesignersComponent,
					),
			},
			{
				// Keyed by the designer's user id: the admin API has no
				// designer-by-id read, but GET /admin/users/:id includes the profile.
				path: 'designers/:userId',
				title: 'Designer | Steeze Admin',
				loadComponent: () =>
					import('./features/users/user-detail/user-detail.component').then(
						(m) => m.UserDetailComponent,
					),
			},
			{
				path: 'users',
				title: 'Users | Steeze Admin',
				loadComponent: () =>
					import('./features/users/users.component').then(
						(m) => m.UsersComponent,
					),
			},
			{
				path: 'users/:userId',
				title: 'User | Steeze Admin',
				loadComponent: () =>
					import('./features/users/user-detail/user-detail.component').then(
						(m) => m.UserDetailComponent,
					),
			},
			{
				path: 'ratings',
				title: 'Ratings | Steeze Admin',
				loadComponent: () =>
					import('./features/ratings/ratings.component').then(
						(m) => m.RatingsComponent,
					),
			},
			{
				path: 'settings',
				title: 'Settings | Steeze Admin',
				loadComponent: () =>
					import('./features/settings/settings.component').then(
						(m) => m.SettingsComponent,
					),
			},
			{ path: '', pathMatch: 'full', redirectTo: 'dashboard' },
		],
	},
	{ path: '**', redirectTo: 'dashboard' },
];
