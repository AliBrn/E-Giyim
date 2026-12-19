-- E-GİYİM veritabanı yapısı (Backend/scripts/db-disa-aktar.js ile üretildi)
SET QUOTED_IDENTIFIER ON;
GO
CREATE TABLE dbo.[Admins] (
    [AdminID] int IDENTITY(1, 1) NOT NULL,
    [FullName] nvarchar(100) NOT NULL,
    [Email] nvarchar(150) NOT NULL,
    [PhoneNumber] nvarchar(30) NULL,
    [PasswordHash] nvarchar(255) NOT NULL,
    [IsActive] bit NOT NULL CONSTRAINT [DF__Admins__IsActive__2A164134] DEFAULT ((1)),
    [CreatedAt] datetime NOT NULL CONSTRAINT [DF__Admins__CreatedA__2B0A656D] DEFAULT (getdate()),
    CONSTRAINT [PK__Admins__719FE4E818CC8AF0] PRIMARY KEY CLUSTERED ([AdminID]),
    CONSTRAINT [UQ__Admins__A9D105343EA2962E] UNIQUE ([Email])
);
GO
CREATE TABLE dbo.[Cart] (
    [CartID] int IDENTITY(1, 1) NOT NULL,
    [UserID] int NULL,
    [ProductID] int NULL,
    [Quantity] int NULL CONSTRAINT [DF__Cart__Quantity__4AB81AF0] DEFAULT ((1)),
    [Size] nvarchar(10) NULL CONSTRAINT [DF__Cart__Size__6E01572D] DEFAULT ('M'),
    CONSTRAINT [PK__Cart__51BCD797331CDADF] PRIMARY KEY CLUSTERED ([CartID])
);
GO
CREATE NONCLUSTERED INDEX [IX_Cart_Kullanici] ON dbo.[Cart] ([UserID]) INCLUDE ([ProductID], [Quantity]);
GO
CREATE TABLE dbo.[Coupons] (
    [CouponID] int IDENTITY(1, 1) NOT NULL,
    [Code] nvarchar(30) NOT NULL,
    [Title] nvarchar(100) NOT NULL,
    [Description] nvarchar(300) NULL,
    [DiscountType] nvarchar(10) NOT NULL,
    [DiscountValue] decimal(18, 2) NOT NULL CONSTRAINT [DF__Coupons__Discoun__3D2915A8] DEFAULT ((0)),
    [MaxDiscount] decimal(18, 2) NULL,
    [MinAmount] decimal(18, 2) NOT NULL CONSTRAINT [DF__Coupons__MinAmou__3E1D39E1] DEFAULT ((0)),
    [PerUserLimit] int NOT NULL CONSTRAINT [DF__Coupons__PerUser__3F115E1A] DEFAULT ((1)),
    [StartsAt] datetime NULL,
    [ExpiresAt] datetime NULL,
    [IsActive] bit NOT NULL CONSTRAINT [DF__Coupons__IsActiv__40058253] DEFAULT ((1)),
    [CreatedAt] datetime NOT NULL CONSTRAINT [DF__Coupons__Created__40F9A68C] DEFAULT (getdate()),
    CONSTRAINT [PK__Coupons__384AF1DA3F219F75] PRIMARY KEY CLUSTERED ([CouponID]),
    CONSTRAINT [UQ__Coupons__A25C5AA725A2E848] UNIQUE ([Code])
);
GO
CREATE TABLE dbo.[Favorites] (
    [FavID] int IDENTITY(1, 1) NOT NULL,
    [UserID] int NULL,
    [ProductID] int NULL,
    [AddedAt] datetime NULL CONSTRAINT [DF__Favorites__Added__45F365D3] DEFAULT (getdate()),
    CONSTRAINT [PK__Favorite__9694C4751157A254] PRIMARY KEY CLUSTERED ([FavID])
);
GO
CREATE NONCLUSTERED INDEX [IX_Favorites_Kullanici] ON dbo.[Favorites] ([UserID]) INCLUDE ([ProductID]);
GO
CREATE TABLE dbo.[OrderDetails] (
    [DetailID] int IDENTITY(1, 1) NOT NULL,
    [OrderID] int NULL,
    [ProductID] int NULL,
    [Quantity] int NULL,
    [UnitPrice] decimal(10, 2) NULL,
    [Size] nvarchar(10) NULL,
    [ItemStatus] nvarchar(50) NULL CONSTRAINT [DF__OrderDeta__ItemS__14270015] DEFAULT ('Hazırlanıyor'),
    CONSTRAINT [PK__OrderDet__135C314D89D83242] PRIMARY KEY CLUSTERED ([DetailID])
);
GO
CREATE NONCLUSTERED INDEX [IX_OrderDetails_Siparis] ON dbo.[OrderDetails] ([OrderID]) INCLUDE ([ProductID], [Quantity], [ItemStatus]);
GO
CREATE NONCLUSTERED INDEX [IX_OrderDetails_Urun] ON dbo.[OrderDetails] ([ProductID]) INCLUDE ([OrderID], [Quantity], [ItemStatus]);
GO
CREATE TABLE dbo.[Orders] (
    [OrderID] int IDENTITY(1, 1) NOT NULL,
    [UserID] int NULL,
    [OrderDate] datetime NULL CONSTRAINT [DF__Orders__OrderDat__4E88ABD4] DEFAULT (getdate()),
    [TotalAmount] decimal(10, 2) NULL,
    [Status] nvarchar(50) NULL CONSTRAINT [DF__Orders__Status__4F7CD00D] DEFAULT ('Hazırlanıyor'),
    [Subtotal] decimal(18, 2) NULL,
    [DiscountAmount] decimal(18, 2) NULL,
    [ShippingFee] decimal(18, 2) NULL,
    [CouponCode] nvarchar(30) NULL,
    [ShippingAddress] nvarchar(500) NULL,
    CONSTRAINT [PK__Orders__C3905BAFB739245B] PRIMARY KEY CLUSTERED ([OrderID])
);
GO
CREATE NONCLUSTERED INDEX [IX_Orders_Kullanici] ON dbo.[Orders] ([UserID]) INCLUDE ([OrderDate], [TotalAmount]);
GO
CREATE TABLE dbo.[Products] (
    [ProductID] int IDENTITY(1, 1) NOT NULL,
    [SellerID] int NULL,
    [ProductName] nvarchar(200) NOT NULL,
    [Description] nvarchar(MAX) NULL,
    [Price] decimal(10, 2) NOT NULL,
    [Stock] int NULL CONSTRAINT [DF__Products__Stock__3F466844] DEFAULT ((1)),
    [ImageURL] nvarchar(MAX) NULL,
    [Category] nvarchar(100) NULL,
    [Tags] nvarchar(MAX) NULL,
    [IsActive] bit NULL CONSTRAINT [DF__Products__IsActi__403A8C7D] DEFAULT ((1)),
    [CreatedAt] datetime NULL CONSTRAINT [DF__Products__Create__412EB0B6] DEFAULT (getdate()),
    [Rating] decimal(2, 1) NULL CONSTRAINT [DF__Products__Rating__5AEE82B9] DEFAULT ((0)),
    [ReviewCount] int NULL CONSTRAINT [DF__Products__Review__5BE2A6F2] DEFAULT ((0)),
    [FastDelivery] bit NULL CONSTRAINT [DF__Products__FastDe__5CD6CB2B] DEFAULT ((0)),
    [ImageVector] nvarchar(MAX) NULL,
    [Brand] nvarchar(100) NULL,
    [Gender] nvarchar(50) NULL,
    [Color] nvarchar(50) NULL,
    [Season] nvarchar(50) NULL,
    [Usage] nvarchar(50) NULL,
    [Year] int NULL,
    [LLM_Context] nvarchar(MAX) NULL,
    CONSTRAINT [PK__Products__B40CC6ED047A9480] PRIMARY KEY CLUSTERED ([ProductID])
);
GO
CREATE NONCLUSTERED INDEX [IX_Products_Kategori] ON dbo.[Products] ([Category], [Gender]) INCLUDE ([ProductName], [Price], [Rating], [ReviewCount], [Stock], [IsActive], [Color], [SellerID], [FastDelivery]);
GO
CREATE NONCLUSTERED INDEX [IX_Products_Cinsiyet] ON dbo.[Products] ([Gender], [Category]) INCLUDE ([ProductName], [Price], [Rating], [ReviewCount], [Stock], [IsActive], [Color], [SellerID], [FastDelivery]);
GO
CREATE NONCLUSTERED INDEX [IX_Products_Puan] ON dbo.[Products] ([Rating] DESC, [ReviewCount] DESC, [ProductID] DESC) INCLUDE ([ProductName], [Price], [Stock], [IsActive], [Gender], [Color], [Category], [SellerID], [FastDelivery]);
GO
CREATE NONCLUSTERED INDEX [IX_Products_Fiyat] ON dbo.[Products] ([Price]) INCLUDE ([Category], [Gender], [IsActive], [Stock], [Rating]);
GO
CREATE NONCLUSTERED INDEX [IX_Products_Satici] ON dbo.[Products] ([SellerID]) INCLUDE ([IsActive], [Stock], [Price]);
GO
CREATE TABLE dbo.[Questions] (
    [QuestionID] int IDENTITY(1, 1) NOT NULL,
    [ProductID] int NULL,
    [UserID] int NULL,
    [Question] nvarchar(500) NOT NULL,
    [Answer] nvarchar(500) NULL,
    [CreatedAt] datetime NULL CONSTRAINT [DF__Questions__Creat__797309D9] DEFAULT (getdate()),
    CONSTRAINT [PK__Question__0DC06F8C61549ED0] PRIMARY KEY CLUSTERED ([QuestionID])
);
GO
CREATE NONCLUSTERED INDEX [IX_Questions_Urun] ON dbo.[Questions] ([ProductID]);
GO
CREATE TABLE dbo.[Reviews] (
    [ReviewID] int IDENTITY(1, 1) NOT NULL,
    [ProductID] int NULL,
    [UserID] int NULL,
    [Rating] int NULL,
    [Comment] nvarchar(500) NULL,
    [CreatedAt] datetime NULL CONSTRAINT [DF__Reviews__Created__73BA3083] DEFAULT (getdate()),
    [IsApproved] bit NULL CONSTRAINT [DF__Reviews__IsAppro__74AE54BC] DEFAULT ((1)),
    CONSTRAINT [PK__Reviews__74BC79AE66BA0B0B] PRIMARY KEY CLUSTERED ([ReviewID])
);
GO
CREATE NONCLUSTERED INDEX [IX_Reviews_Urun] ON dbo.[Reviews] ([ProductID]);
GO
CREATE TABLE dbo.[Sellers] (
    [SellerID] int IDENTITY(1, 1) NOT NULL,
    [StoreName] nvarchar(100) NOT NULL,
    [Email] nvarchar(255) NULL,
    [Rating] decimal(3, 1) NULL CONSTRAINT [DF__Sellers__Rating__3B75D760] DEFAULT ((0)),
    [Address] nvarchar(MAX) NULL,
    [City] nvarchar(50) NULL,
    [TaxNumber] nvarchar(20) NULL,
    [PasswordHash] nvarchar(255) NULL,
    [Username] nvarchar(50) NULL,
    [WalletBalance] decimal(18, 2) NULL CONSTRAINT [DF__Sellers__WalletB__01142BA1] DEFAULT ((0.00)),
    [IsActive] bit NULL CONSTRAINT [DF__Sellers__IsActiv__02084FDA] DEFAULT ((1)),
    [TotalEarnings] decimal(18, 2) NULL CONSTRAINT [DF__Sellers__TotalEa__02FC7413] DEFAULT ((0.00)),
    [CommissionRate] decimal(5, 2) NULL CONSTRAINT [DF__Sellers__Commiss__03F0984C] DEFAULT ((10.00)),
    [PhoneNumber] nvarchar(20) NULL,
    CONSTRAINT [PK__Sellers__7FE3DBA173C314C3] PRIMARY KEY CLUSTERED ([SellerID])
);
GO
CREATE TABLE dbo.[Users] (
    [UserID] int IDENTITY(1, 1) NOT NULL,
    [FullName] nvarchar(100) NOT NULL,
    [Email] nvarchar(100) NOT NULL,
    [Password] nvarchar(255) NOT NULL,
    [Address] nvarchar(500) NULL,
    [CreatedAt] datetime NULL CONSTRAINT [DF__Users__CreatedAt__38996AB5] DEFAULT (getdate()),
    [Username] nvarchar(50) NULL,
    [PhoneNumber] nvarchar(20) NULL,
    [IsActive] bit NOT NULL CONSTRAINT [DF_Users_IsActive] DEFAULT ((1)),
    CONSTRAINT [PK__Users__1788CCACF34943F2] PRIMARY KEY CLUSTERED ([UserID]),
    CONSTRAINT [UQ__Users__A9D105340982C833] UNIQUE ([Email])
);
GO
ALTER TABLE dbo.[Cart] ADD CONSTRAINT [FK__Cart__ProductID__49C3F6B7] FOREIGN KEY ([ProductID]) REFERENCES dbo.[Products] ([ProductID]);
GO
ALTER TABLE dbo.[Cart] ADD CONSTRAINT [FK__Cart__UserID__48CFD27E] FOREIGN KEY ([UserID]) REFERENCES dbo.[Users] ([UserID]);
GO
ALTER TABLE dbo.[Favorites] ADD CONSTRAINT [FK__Favorites__Produ__44FF419A] FOREIGN KEY ([ProductID]) REFERENCES dbo.[Products] ([ProductID]);
GO
ALTER TABLE dbo.[Favorites] ADD CONSTRAINT [FK__Favorites__UserI__440B1D61] FOREIGN KEY ([UserID]) REFERENCES dbo.[Users] ([UserID]);
GO
ALTER TABLE dbo.[OrderDetails] ADD CONSTRAINT [FK__OrderDeta__Order__52593CB8] FOREIGN KEY ([OrderID]) REFERENCES dbo.[Orders] ([OrderID]);
GO
ALTER TABLE dbo.[OrderDetails] ADD CONSTRAINT [FK__OrderDeta__Produ__534D60F1] FOREIGN KEY ([ProductID]) REFERENCES dbo.[Products] ([ProductID]);
GO
ALTER TABLE dbo.[Orders] ADD CONSTRAINT [FK__Orders__UserID__4D94879B] FOREIGN KEY ([UserID]) REFERENCES dbo.[Users] ([UserID]);
GO
ALTER TABLE dbo.[Products] ADD CONSTRAINT [FK__Products__Seller__3E52440B] FOREIGN KEY ([SellerID]) REFERENCES dbo.[Sellers] ([SellerID]);
GO
ALTER TABLE dbo.[Questions] ADD CONSTRAINT [FK__Questions__Produ__778AC167] FOREIGN KEY ([ProductID]) REFERENCES dbo.[Products] ([ProductID]);
GO
ALTER TABLE dbo.[Questions] ADD CONSTRAINT [FK__Questions__UserI__787EE5A0] FOREIGN KEY ([UserID]) REFERENCES dbo.[Users] ([UserID]);
GO
ALTER TABLE dbo.[Reviews] ADD CONSTRAINT [FK__Reviews__Product__70DDC3D8] FOREIGN KEY ([ProductID]) REFERENCES dbo.[Products] ([ProductID]);
GO
ALTER TABLE dbo.[Reviews] ADD CONSTRAINT [FK__Reviews__UserID__71D1E811] FOREIGN KEY ([UserID]) REFERENCES dbo.[Users] ([UserID]);
GO
ALTER TABLE dbo.[Reviews] ADD CONSTRAINT [CK__Reviews__Rating__72C60C4A] CHECK ([Rating]>=(1) AND [Rating]<=(5));
GO
