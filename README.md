# NFT 市场交互工具

基于 Viem 库的 NFT 市场智能合约交互工具，支持在 Sepolia 测试网上进行 NFT 上架、购买和取消上架操作。

## 功能特性

- ✅ 使用 Viem 库与以太坊交互
- ✅ 连接 Sepolia 测试网
- ✅ NFT 上架功能（list）
- ✅ 取消上架功能（cancelListing）
- ✅ NFT 购买功能（buy）
- ✅ 支持白名单购买（使用 Merkle 证明）
- ✅ 查询活跃上架列表
- ✅ 账户余额查询

## 项目结构

```
├── nftMarket.js          # 核心 NFT 市场交互类
├── example.js            # 使用示例和演示
├── test.js              # 功能测试脚本
├── address.js           # 合约地址配置
├── abi/                 # 合约 ABI 文件
│   ├── permitNFTMarket.json
│   ├── MyERC721.json
│   └── PermitERC20.json
├── .env                 # 环境变量配置
├── .gitignore          # Git 忽略文件
└── package.json        # 项目依赖
```

## 快速开始

### 1. 安装依赖

```bash
npm install
```

### 2. 配置环境变量

创建 `.env` 文件并添加你的私钥：

```env
PRIVATE_KEY=0x你的私钥
```

⚠️ **安全提醒**: 
- 请使用测试账户的私钥
- 不要将 `.env` 文件提交到 Git 仓库
- 确保账户有足够的 Sepolia ETH 用于 gas 费用

### 3. 运行测试

```bash
npm test
```

### 4. 运行示例

```bash
npm start
```

## 使用方法

### 基本使用

```javascript
import { NFTMarket } from './nftMarket.js'
import { CONTRACT_ADDRESSES } from './address.js'

// 初始化 NFT 市场客户端
const market = new NFTMarket(process.env.PRIVATE_KEY)

// 查看活跃上架
const activeListings = await market.getActiveListings()

// 查看我的上架
const myListings = await market.getSellerActiveListings(market.account.address)
```

### 上架 NFT

```javascript
// 上架 NFT（需要先授权）
await market.approveNFT(CONTRACT_ADDRESSES.MY_ERC721, 1n)
await market.listNFT(
  CONTRACT_ADDRESSES.MY_ERC721,  // NFT 合约地址
  1n,                            // Token ID
  '0.01',                        // 价格（ETH）
  false                          // 是否仅白名单
)
```

### 购买 NFT

```javascript
// 普通购买
await market.buyNFT(1n)  // 上架 ID

// 白名单购买（需要 Merkle 证明）
const merkleProof = ['0x...', '0x...']
await market.buyNFT(1n, merkleProof)
```

### 取消上架

```javascript
await market.cancelListing(1n)  // 上架 ID
```

## 合约地址

当前配置的 Sepolia 测试网合约地址：

- **NFT 市场合约**: `0x7Ab1648D5b7D12822e7B1A5180748997d49294BE`
- **NFT 合约**: `0x3135e708310121e5ed78f0d4d8881ee8abe104c8`
- **支付代币合约**: `0x499255FBf73AD93ba0ECaeAED0c5D7066E338781`

## API 参考

### NFTMarket 类

#### 构造函数
- `new NFTMarket(privateKey)` - 创建 NFT 市场客户端

#### 主要方法

##### 上架相关
- `listNFT(nftContract, tokenId, price, whitelistOnly, paymentToken)` - 上架 NFT
- `cancelListing(listingId)` - 取消上架
- `getListing(listingId)` - 获取上架详情

##### 购买相关
- `buyNFT(listingId, merkleProof)` - 购买 NFT

##### 查询相关
- `getActiveListings()` - 获取所有活跃上架
- `getSellerActiveListings(seller)` - 获取指定卖家的活跃上架
- `getBalance()` - 获取账户余额

##### 授权相关
- `approveNFT(nftContract, tokenId)` - 授权 NFT 给市场合约
- `isApproved(nftContract, tokenId)` - 检查 NFT 是否已授权

## 注意事项

1. **网络**: 当前配置为 Sepolia 测试网
2. **Gas 费用**: 确保账户有足够的 ETH 支付 gas 费用
3. **NFT 授权**: 上架前必须先将 NFT 授权给市场合约
4. **白名单功能**: 需要有效的 Merkle 证明才能购买白名单 NFT
5. **错误处理**: 所有方法都包含错误处理和详细日志

## 开发和调试

### 查看交易详情

所有交易都会返回交易哈希，你可以在 [Sepolia Etherscan](https://sepolia.etherscan.io/) 上查看详情。

### 常见问题

1. **"insufficient funds for gas"**: 账户 ETH 不足
2. **"ERC721: approve caller is not owner"**: 你不是 NFT 的拥有者
3. **"Listing not active"**: 上架已被取消或不存在
4. **"Invalid merkle proof"**: 白名单证明无效

## 许可证

MIT License

## 技术亮点

- 使用 Viem 库与以太坊交互
- 支持白名单购买（使用 Merkle 证明）
- 查询活跃上架列表和账户余额

## 故障排除指南

1. **检查网络连接**: 确保你连接到 Sepolia 测试网
2. **检查 gas 费用**: 确保账户有足够的 ETH 支付 gas 费用
3. **检查 NFT 授权**: 确保 NFT 已授权给市场合约
4. **检查白名单证明**: 确保白名单证明有效
