import { Test, TestingModule } from '@nestjs/testing';
import { BadRequestException, NotFoundException } from '@nestjs/common';
import { OrdersService } from './orders.service';
import { PrismaService } from '../prisma/prisma.service';
import { OpenTailorService } from '../measurements/open-tailor.service';
import { NotificationsService } from '../notifications/notifications.service';
import { SettingsService } from '../settings/settings.service';
import { RefundsService } from '../payments/refunds.service';

/**
 * Covers the money math on order creation: what the customer is charged and
 * what the platform keeps.
 */
describe('OrdersService - price calculation', () => {
  let service: OrdersService;
  let createdOrderData: any;
  let settings: Record<string, string>;

  const design = {
    id: 'design-1',
    designerId: 'designer-1',
    basePrice: 45000,
    currency: 'NGN',
    isPublished: true,
    isActive: true,
    estimatedDays: 7,
    designer: { id: 'designer-1', isVerified: true, user: { isActive: true } },
    fabricOptions: [
      { id: 'fabric-1', priceAdjustment: 5000, isAvailable: true },
      { id: 'fabric-unavailable', priceAdjustment: 1000, isAvailable: false },
    ],
    addOns: [
      { id: 'addon-1', price: 3000, isAvailable: true },
      { id: 'addon-2', price: 1500, isAvailable: true },
      { id: 'addon-off', price: 900, isAvailable: false },
    ],
    sizePricings: [] as { sizeLabel: string; priceAdjustment: number }[],
  };

  const address = {
    id: 'address-1',
    label: 'Home',
    street: '1 Allen Avenue',
    city: 'Ikeja',
    state: 'Lagos',
    country: 'Nigeria',
    postalCode: null,
    latitude: null,
    longitude: null,
  };

  const prismaMock: any = {
    design: { findUnique: jest.fn() },
    address: { findFirst: jest.fn() },
    platformSetting: { findUnique: jest.fn() },
    user: { findUnique: jest.fn() },
    order: { count: jest.fn(), create: jest.fn(), findUnique: jest.fn() },
    $transaction: jest.fn(),
  };

  beforeEach(async () => {
    jest.clearAllMocks();
    createdOrderData = undefined;
    settings = { commission_percentage: '10', delivery_fee: '0' };

    prismaMock.design.findUnique.mockResolvedValue(design);
    prismaMock.address.findFirst.mockResolvedValue(address);
    prismaMock.user.findUnique.mockResolvedValue({
      id: 'customer-1',
      role: 'CUSTOMER',
      openTailorEmail: null,
    });
    prismaMock.order.count.mockResolvedValue(0);
    // create() re-reads the order through findOne before returning it.
    prismaMock.order.findUnique.mockImplementation(async () => ({
      id: 'order-1',
      customerId: 'customer-1',
      designer: { userId: 'designer-user-1' },
      ...createdOrderData,
    }));
    prismaMock.platformSetting.findUnique.mockImplementation(
      async ({ where }: any) =>
        where.key in settings
          ? { key: where.key, value: settings[where.key] }
          : null,
    );

    // Capture what the service would persist without needing a database.
    prismaMock.$transaction.mockImplementation(async (callback: any) => {
      const tx = {
        order: {
          create: jest.fn(async ({ data }: any) => {
            createdOrderData = data;
            return { id: 'order-1', ...data };
          }),
        },
        orderAddOnSelection: { createMany: jest.fn() },
        orderFabricSelection: { create: jest.fn() },
        orderStatusHistory: { create: jest.fn() },
      };
      return callback(tx);
    });

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        OrdersService,
        SettingsService,
        { provide: PrismaService, useValue: prismaMock },
        {
          provide: OpenTailorService,
          useValue: { getMeasurementsByEmail: jest.fn() },
        },
        {
          provide: NotificationsService,
          useValue: { notifyOrderUpdate: jest.fn(), create: jest.fn() },
        },
        { provide: RefundsService, useValue: { refundOrder: jest.fn() } },
      ],
    }).compile();

    service = module.get<OrdersService>(OrdersService);
  });

  const baseDto = {
    designId: 'design-1',
    deliveryAddressId: 'address-1',
  } as any;

  it('charges the base price when nothing is customised', async () => {
    await service.create('customer-1', { ...baseDto });

    expect(Number(createdOrderData.totalPrice)).toBe(45000);
  });

  it('adds fabric, size, add-ons and the platform delivery fee into the total', async () => {
    settings.delivery_fee = '2500';
    prismaMock.design.findUnique.mockResolvedValue({
      ...design,
      sizePricings: [{ sizeLabel: 'XL', priceAdjustment: 2000 }],
    });

    await service.create('customer-1', {
      ...baseDto,
      fabricOptionId: 'fabric-1',
      sizeLabel: 'XL',
      addOnIds: [{ addOnId: 'addon-1' }, { addOnId: 'addon-2' }],
    });

    // 45000 base + 5000 fabric + 2000 size + 4500 add-ons + 2500 delivery
    expect(Number(createdOrderData.totalPrice)).toBe(59000);
    expect(Number(createdOrderData.fabricPriceAdjustment)).toBe(5000);
    expect(Number(createdOrderData.sizePriceAdjustment)).toBe(2000);
    expect(Number(createdOrderData.addOnsTotal)).toBe(4500);
    expect(Number(createdOrderData.deliveryFee)).toBe(2500);
  });

  it('ignores a delivery fee sent by the client', async () => {
    await service.create('customer-1', { ...baseDto, deliveryFee: 0.01 });

    expect(Number(createdOrderData.deliveryFee)).toBe(0);
    expect(Number(createdOrderData.totalPrice)).toBe(45000);
  });

  it('takes commission at the configured percentage of the total', async () => {
    settings.delivery_fee = '5000';

    await service.create('customer-1', { ...baseDto });

    expect(Number(createdOrderData.totalPrice)).toBe(50000);
    expect(Number(createdOrderData.platformCommission)).toBe(5000);
  });

  it('honours a commission percentage changed by an admin', async () => {
    settings.commission_percentage = '15';

    await service.create('customer-1', { ...baseDto });

    expect(Number(createdOrderData.platformCommission)).toBe(6750);
  });

  it('falls back to 10% when the setting is missing', async () => {
    delete settings.commission_percentage;

    await service.create('customer-1', { ...baseDto });

    expect(Number(createdOrderData.platformCommission)).toBe(4500);
  });

  it('requires one of the priced sizes when the designer prices by size', async () => {
    prismaMock.design.findUnique.mockResolvedValue({
      ...design,
      sizePricings: [{ sizeLabel: 'XL', priceAdjustment: 2000 }],
    });

    await expect(
      service.create('customer-1', { ...baseDto, sizeLabel: 'XXXL' }),
    ).rejects.toThrow('Choose a size: XL');
    await expect(service.create('customer-1', { ...baseDto })).rejects.toThrow(
      BadRequestException,
    );
  });

  it('accepts any size label when the design has no size pricing', async () => {
    await service.create('customer-1', { ...baseDto, sizeLabel: 'Custom' });

    expect(createdOrderData.sizeLabel).toBe('Custom');
    expect(Number(createdOrderData.sizePriceAdjustment)).toBe(0);
  });

  it('rejects the same add-on chosen twice', async () => {
    await expect(
      service.create('customer-1', {
        ...baseDto,
        addOnIds: [{ addOnId: 'addon-1' }, { addOnId: 'addon-1' }],
      }),
    ).rejects.toThrow('Each add-on can only be chosen once');
  });

  it('rejects a fabric option the designer has turned off', async () => {
    await expect(
      service.create('customer-1', {
        ...baseDto,
        fabricOptionId: 'fabric-unavailable',
      }),
    ).rejects.toThrow(BadRequestException);
  });

  it('rejects an add-on the designer has turned off', async () => {
    await expect(
      service.create('customer-1', {
        ...baseDto,
        addOnIds: [{ addOnId: 'addon-off' }],
      }),
    ).rejects.toThrow(BadRequestException);
  });

  it('rejects an address belonging to someone else', async () => {
    prismaMock.address.findFirst.mockResolvedValue(null);

    await expect(service.create('customer-1', { ...baseDto })).rejects.toThrow(
      BadRequestException,
    );
  });

  it('rejects an unpublished design', async () => {
    prismaMock.design.findUnique.mockResolvedValue({
      ...design,
      isPublished: false,
    });

    await expect(service.create('customer-1', { ...baseDto })).rejects.toThrow(
      NotFoundException,
    );
  });

  it('rejects a design whose designer is not verified', async () => {
    prismaMock.design.findUnique.mockResolvedValue({
      ...design,
      designer: { ...design.designer, isVerified: false },
    });

    await expect(service.create('customer-1', { ...baseDto })).rejects.toThrow(
      NotFoundException,
    );
  });

  it('snapshots the delivery address onto the order', async () => {
    await service.create('customer-1', { ...baseDto });

    expect(createdOrderData.deliveryAddressSnapshot).toMatchObject({
      street: '1 Allen Avenue',
      city: 'Ikeja',
      state: 'Lagos',
    });
  });

  it('opens the order awaiting payment', async () => {
    await service.create('customer-1', { ...baseDto });

    expect(createdOrderData.status).toBe('PENDING_PAYMENT');
  });
});
