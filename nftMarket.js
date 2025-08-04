import { createPublicClient, createWalletClient, http, formatEther, parseEther, encodeFunctionData } from 'viem'
import { sepolia } from 'viem/chains'
import { privateKeyToAccount } from 'viem/accounts'
import dotenv from 'dotenv'
import { CONTRACT_ADDRESSES } from './address.js'
import permitNFTMarketABI from './abi/permitNFTMarket.json' assert { type: 'json' }
import myERC721ABI from './abi/MyERC721.json' assert { type: 'json' }
import permitERC20ABI from './abi/PermitERC20.json' assert { type: 'json' }
import multicalHelperABI from './abi/MulticallHelper.json' assert { type: 'json' }

dotenv.config()

// 配置 Sepolia 测试网客户端
const publicClient = createPublicClient({
  chain: sepolia,
  transport: http()
})

// 创建钱包客户端（需要私钥）
function createWallet(privateKey) {
  const account = privateKeyToAccount(privateKey)
  return createWalletClient({
    account,
    chain: sepolia,
    transport: http()
  })
}

/**
 * NFT 市场交互类
 */
export class NFTMarket {
  constructor(privateKey) {
    if (!privateKey) {
      throw new Error('需要提供私钥来创建钱包')
    }
    this.walletClient = createWallet(privateKey)
    this.publicClient = createPublicClient({
      chain: sepolia,
      transport: http()
    })
    this.account = this.walletClient.account
    this.marketAddress = CONTRACT_ADDRESSES.NFT_MARKET
    this.nftAddress = CONTRACT_ADDRESSES.MY_ERC721
  }

  /**
   * 上架 NFT（list 功能）
   * @param {string} nftContract - NFT 合约地址
   * @param {bigint} tokenId - Token ID
   * @param {string} price - 价格（代币单位）
   * @param {boolean} whitelistOnly - 是否仅白名单可购买
   * @param {string} paymentToken - 支付代币地址（可选）
   */
  async listNFT(nftContract, tokenId, price, whitelistOnly = false, paymentToken = null) {
    try {
      console.log(`🔄 正在上架 NFT...`)
      console.log(`NFT 合约: ${nftContract}`)
      console.log(`Token ID: ${tokenId}`)
      console.log(`价格: ${price}`)
      console.log(`仅白名单: ${whitelistOnly}`)

      const priceInWei = parseEther(price)

      let hash
      if (paymentToken) {
        // 使用指定支付代币的 list 函数
        hash = await this.walletClient.writeContract({
          address: this.marketAddress,
          abi: permitNFTMarketABI,
          functionName: 'list',
          args: [nftContract, tokenId, priceInWei, paymentToken, whitelistOnly]
        })
      } else {
        // 使用默认支付代币的 list 函数
        hash = await this.walletClient.writeContract({
          address: this.marketAddress,
          abi: permitNFTMarketABI,
          functionName: 'list',
          args: [nftContract, tokenId, priceInWei, whitelistOnly]
        })
      }

      console.log(`✅ 上架交易已提交: ${hash}`)
      
      // 等待交易确认
      const receipt = await publicClient.waitForTransactionReceipt({ hash })
      console.log(`✅ 上架成功! 区块: ${receipt.blockNumber}`)
      
      return { hash, receipt }
    } catch (error) {
      console.error(`❌ 上架失败:`, error.message)
      throw error
    }
  }

  /**
   * 取消上架（cancelListing 功能）
   * @param {bigint} listingId - 上架 ID
   */
  async cancelListing(listingId) {
    try {
      console.log(`🔄 正在取消上架 ID: ${listingId}`)

      const hash = await this.walletClient.writeContract({
        address: this.marketAddress,
        abi: permitNFTMarketABI,
        functionName: 'cancelListing',
        args: [listingId]
      })

      console.log(`✅ 取消上架交易已提交: ${hash}`)
      
      // 等待交易确认
      const receipt = await publicClient.waitForTransactionReceipt({ hash })
      console.log(`✅ 取消上架成功! 区块: ${receipt.blockNumber}`)
      
      return { hash, receipt }
    } catch (error) {
      console.error(`❌ 取消上架失败:`, error.message)
      throw error
    }
  }

  /**
   * 购买 NFT（buy 功能）
   * @param {bigint} listingId - 上架 ID
   */
  async buyNFT(listingId) {
    try {
      console.log(`🔄 正在购买 NFT，上架 ID: ${listingId}`)

      // 首先获取上架信息
      const listing = await this.getListing(listingId)
      if (!listing || !listing.isActive) {
        throw new Error('上架不存在或已取消')
      }

      // 检查是使用 ETH 还是 ERC20 代币购买
      const isETHPayment = listing.paymentToken === '0x0000000000000000000000000000000000000000'
      
      if (isETHPayment) {
        console.log(`价格: ${formatEther(listing.price)} ETH`)
      } else {
        console.log(`价格: ${formatEther(listing.price)} 代币 (${listing.paymentToken})`)
        
        // 检查 ERC20 代币余额
        const balance = await publicClient.readContract({
          address: listing.paymentToken,
          abi: permitERC20ABI,
          functionName: 'balanceOf',
          args: [this.account.address]
        })
        
        if (balance < listing.price) {
          throw new Error(`ERC20 代币余额不足，需要: ${formatEther(listing.price)}，当前: ${formatEther(balance)}`)
        }
        
        // 检查 ERC20 代币授权
        const allowance = await publicClient.readContract({
          address: listing.paymentToken,
          abi: permitERC20ABI,
          functionName: 'allowance',
          args: [this.account.address, this.marketAddress]
        })
        
        if (allowance < listing.price) {
          throw new Error(`ERC20 代币授权不足，需要: ${formatEther(listing.price)}，当前: ${formatEther(allowance)}`)
        }
        
        console.log(`✅ ERC20 代币余额: ${formatEther(balance)}`)
        console.log(`✅ ERC20 代币授权: ${formatEther(allowance)}`)
      }
      
      // 生成并打印 calldata
      const calldata = encodeFunctionData({
        abi: permitNFTMarketABI,
        functionName: 'buy',
        args: [listingId]
      })
      
      
      // 普通购买
      const hash = await this.walletClient.writeContract({
        address: this.marketAddress,
        abi: permitNFTMarketABI,
        functionName: 'buy',
        args: [listingId],
        value: isETHPayment ? listing.price : 0n  // 只有 ETH 支付时才发送 value
      })

      console.log(`✅ 购买交易已提交: ${hash}`)
      
      // 等待交易确认
      const receipt = await publicClient.waitForTransactionReceipt({ hash })
      console.log(`✅ 购买成功! 区块: ${receipt.blockNumber}`)
      
      return { hash, receipt }
    } catch (error) {
      console.error(`❌ 购买失败:`, error.message)
      throw error
    }
  }

  /**
   * 获取上架信息
   * @param {bigint} listingId - 上架 ID
   */
  async getListing(listingId) {
    try {
      const listing = await publicClient.readContract({
        address: this.marketAddress,
        abi: permitNFTMarketABI,
        functionName: 'listings',
        args: [listingId]
      })

      // 根据合约 ABI 的正确顺序解析数据
      return {
        seller: listing[0],        // address
        nftContract: listing[1],   // address
        tokenId: listing[2],       // uint256
        listingId: listing[3],     // uint256
        price: listing[4],         // uint256
        paymentToken: listing[5],  // address
        isActive: listing[6],      // bool
        whitelistOnly: listing[7]  // bool
      }
    } catch (error) {
      console.error(`❌ 获取上架信息失败:`, error.message)
      return null
    }
  }

  /**
   * 获取活跃的上架列表
   */
  async getActiveListings() {
    try {
      const listings = await publicClient.readContract({
        address: this.marketAddress,
        abi: permitNFTMarketABI,
        functionName: 'getActiveListings'
      })

      console.log(`📋 找到 ${listings.length} 个活跃上架`)
      return listings
    } catch (error) {
      console.error(`❌ 获取活跃上架失败:`, error.message)
      return []
    }
  }

  /**
   * 获取用户的活跃上架
   * @param {string} seller - 卖家地址
   */
  async getSellerActiveListings(seller) {
    try {
      const listings = await publicClient.readContract({
        address: this.marketAddress,
        abi: permitNFTMarketABI,
        functionName: 'getSellerActiveListings',
        args: [seller]
      })

      console.log(`📋 卖家 ${seller} 有 ${listings.length} 个活跃上架`)
      return listings
    } catch (error) {
      console.error(`❌ 获取卖家上架失败:`, error.message)
      return []
    }
  }

  /**
   * 授权 NFT 给市场合约
   * @param {string} nftContract - NFT 合约地址
   * @param {bigint} tokenId - Token ID
   */
  async approveNFT(nftContract, tokenId) {
    try {
      console.log(`🔄 正在授权 NFT ${tokenId} 给市场合约...`)

      const hash = await this.walletClient.writeContract({
        address: nftContract,
        abi: myERC721ABI,
        functionName: 'approve',
        args: [this.marketAddress, tokenId]
      })

      console.log(`✅ 授权交易已提交: ${hash}`)
      
      const receipt = await publicClient.waitForTransactionReceipt({ hash })
      console.log(`✅ 授权成功! 区块: ${receipt.blockNumber}`)
      
      return { hash, receipt }
    } catch (error) {
      console.error(`❌ 授权失败:`, error.message)
      throw error
    }
  }

  /**
   * 检查 NFT 是否已授权给市场合约
   * @param {string} nftContract - NFT 合约地址
   * @param {bigint} tokenId - Token ID
   */
  async isApproved(nftContract, tokenId) {
    try {
      const approved = await publicClient.readContract({
        address: nftContract,
        abi: myERC721ABI,
        functionName: 'getApproved',
        args: [tokenId]
      })

      return approved.toLowerCase() === this.marketAddress.toLowerCase()
    } catch (error) {
      console.error(`❌ 检查授权失败:`, error.message)
      return false
    }
  }

  /**
   * 获取账户余额
   */
  async getBalance() {
    try {
      const balance = await publicClient.getBalance({
        address: this.account.address
      })
      
      console.log(`💰 账户余额: ${formatEther(balance)} ETH`)
      return balance
    } catch (error) {
      console.error(`❌ 获取余额失败:`, error.message)
      return 0n
    }
  }

  /**
   * 获取当前账户拥有的 NFT 数量
   * @param {string} nftContract - NFT 合约地址（可选，默认使用配置的 NFT 合约）
   */
  async getNFTBalance(nftContract = this.nftAddress) {
    try {
      const balance = await publicClient.readContract({
        address: nftContract,
        abi: myERC721ABI,
        functionName: 'balanceOf',
        args: [this.account.address]
      })
      
      console.log(`🎨 NFT 数量: ${balance.toString()}`)
      return balance
    } catch (error) {
      console.error(`❌ 获取 NFT 数量失败:`, error.message)
      return 0n
    }
  }
  // 获取下一个listingId
  async getNextListingId() {
    try {
      const nextListingId = await publicClient.readContract({
        address: this.marketAddress,
        abi: permitNFTMarketABI,
        functionName: 'nextListingId'
      })
      
      console.log(`下一个listingId: ${nextListingId.toString()}`)
      return nextListingId
    } catch (error) {
      console.error(`❌ 获取下一个listingId失败:`, error.message)
      return 0n
    }
  }

  // 授权代币给市场合约
  async approveERC20(erc20Address, amount) {
    try {
      console.log(`🔄 正在授权代币给市场合约...`)
      const hash = await this.walletClient.writeContract({
        address: erc20Address,
        abi: permitERC20ABI,
        functionName: 'approve',
        args: [this.marketAddress, amount]
      })
      console.log(`✅ 授权交易已提交: ${hash}`)
      const receipt = await publicClient.waitForTransactionReceipt({ hash })
      console.log(`✅ 授权成功! 区块: ${receipt.blockNumber}`)
      return { hash, receipt }
    } catch (error) {
      console.error(`❌ 授权失败:`, error.message)
      throw error
    }
  }

  // 检查授权
  async isApprovedERC20(erc20Address) {
    try {
      const approved = await publicClient.readContract({
        address: erc20Address,
        abi: permitERC20ABI,
        functionName: 'allowance',
        args: [this.account.address, this.marketAddress]
      })
      return approved > 0
    } catch (error) {
      console.error(`❌ 检查授权失败:`, error.message)
      return false
    }
  }

  // 获取ERC20代币余额
  async getERC20Balance(erc20Address) {
    try {
      const balance = await publicClient.readContract({
        address: erc20Address,
        abi: permitERC20ABI,
        functionName: 'balanceOf',
        args: [this.account.address]
      })
      return balance
    } catch (error) {
      console.error(`❌ 获取ERC20余额失败:`, error.message)
      return 0n
    }
  }

  // 获取ERC20代币授权额度
  async getERC20Allowance(erc20Address) {
    try {
      const allowance = await publicClient.readContract({
        address: erc20Address,
        abi: permitERC20ABI,
        functionName: 'allowance',
        args: [this.account.address, this.marketAddress]
      })
      return allowance
    } catch (error) {
      console.error(`❌ 获取ERC20授权失败:`, error.message)
      return 0n
    }
  }

  /**
   * 创建 Permit 和 Buy 的批量调用数据
   * @param {Object} permitData - Permit 签名数据
   * @param {string} permitData.owner - 代币拥有者地址
   * @param {string} permitData.spender - 被授权者地址（通常是市场合约）
   * @param {bigint} permitData.value - 授权金额
   * @param {bigint} permitData.deadline - 签名过期时间
   * @param {number} permitData.v - 签名参数 v
   * @param {string} permitData.r - 签名参数 r
   * @param {string} permitData.s - 签名参数 s
   * @param {bigint} listingId - 上架 ID
   * @returns {Promise<string[]>} 批量调用数据数组
   */
  async createPermitAndBuyData(permitData, listingId) {
    try {
      console.log(`🔧 创建 Permit + Buy 批量调用数据`)
      console.log(`  上架 ID: ${listingId}`)
      console.log(`  Permit 拥有者: ${permitData.owner}`)
      console.log(`  Permit 授权额度: ${formatEther(permitData.value)}`)
      
      const callDataArray = await this.publicClient.readContract({
        address: CONTRACT_ADDRESSES.MULTICALL_HELPER,
        abi: multicalHelperABI,
        functionName: 'createPermitAndBuyData',
        args: [
          {
            owner: permitData.owner,
            spender: permitData.spender,
            value: permitData.value,
            deadline: permitData.deadline,
            v: permitData.v,
            r: permitData.r,
            s: permitData.s
          },
          listingId
        ]
      })
      
      console.log(`✅ 生成批量调用数据，包含 ${callDataArray.length} 个调用`)
      return callDataArray
    } catch (error) {
      console.error(`❌ 创建 Permit + Buy 数据失败:`, error.message)
      return null
    }
  }

  /**
   * 创建 Permit 和 Claim 的批量调用数据（用于白名单购买）
   * @param {Object} permitData - Permit 签名数据
   * @param {string} permitData.owner - 代币拥有者地址
   * @param {string} permitData.spender - 被授权者地址（通常是市场合约）
   * @param {bigint} permitData.value - 授权金额
   * @param {bigint} permitData.deadline - 签名过期时间
   * @param {number} permitData.v - 签名参数 v
   * @param {string} permitData.r - 签名参数 r
   * @param {string} permitData.s - 签名参数 s
   * @param {bigint} listingId - 上架 ID
   * @param {string[]} merkleProof - Merkle 证明数组
   * @returns {Promise<string[]>} 批量调用数据数组
   */
  async createPermitAndClaimData(permitData, listingId, merkleProof) {
    try {
      console.log(`🔧 创建 Permit + Claim 批量调用数据（白名单购买）`)
      console.log(`  上架 ID: ${listingId}`)
      console.log(`  Permit 拥有者: ${permitData.owner}`)
      console.log(`  Permit 授权额度: ${formatEther(permitData.value)}`)
      console.log(`  Merkle 证明长度: ${merkleProof.length}`)
      
      const callDataArray = await this.publicClient.readContract({
        address: CONTRACT_ADDRESSES.MULTICALL_HELPER,
        abi: multicalHelperABI,
        functionName: 'createPermitAndClaimData',
        args: [
          {
            owner: permitData.owner,
            spender: permitData.spender,
            value: permitData.value,
            deadline: permitData.deadline,
            v: permitData.v,
            r: permitData.r,
            s: permitData.s
          },
          listingId,
          merkleProof
        ]
      })
      
      console.log(`✅ 生成白名单批量调用数据，包含 ${callDataArray.length} 个调用`)
      return callDataArray
    } catch (error) {
      console.error(`❌ 创建 Permit + Claim 数据失败:`, error.message)
      return null
    }
  }

  /**
   * 获取代币余额
   * @param {string} tokenAddress - 代币合约地址
   * @param {string} accountAddress - 账户地址
   * @returns {Promise<bigint>} 代币余额
   */
  async getTokenBalance(tokenAddress, accountAddress) {
    try {
      const balance = await this.publicClient.readContract({
        address: tokenAddress,
        abi: [{
          "type": "function",
          "name": "balanceOf",
          "inputs": [{"name": "account", "type": "address"}],
          "outputs": [{"name": "", "type": "uint256"}],
          "stateMutability": "view"
        }],
        functionName: 'balanceOf',
        args: [accountAddress]
      })
      return balance
    } catch (error) {
      console.error('❌ 获取代币余额失败:', error.message)
      return BigInt(0)
    }
  }

  /**
   * 获取代币授权额度
   * @param {string} tokenAddress - 代币合约地址
   * @param {string} ownerAddress - 拥有者地址
   * @param {string} spenderAddress - 被授权者地址
   * @returns {Promise<bigint>} 授权额度
   */
  async getTokenAllowance(tokenAddress, ownerAddress, spenderAddress) {
    try {
      const allowance = await this.publicClient.readContract({
        address: tokenAddress,
        abi: [{
          "type": "function",
          "name": "allowance",
          "inputs": [
            {"name": "owner", "type": "address"},
            {"name": "spender", "type": "address"}
          ],
          "outputs": [{"name": "", "type": "uint256"}],
          "stateMutability": "view"
        }],
        functionName: 'allowance',
        args: [ownerAddress, spenderAddress]
      })
      return allowance
    } catch (error) {
      console.error('❌ 获取代币授权失败:', error.message)
      return BigInt(0)
    }
  }

  /**
   * 执行批量调用（Multicall）
   * @param {string[]} callDataArray - 批量调用数据数组
   * @returns {Promise<string>} 交易哈希
   */
  async multicall(callDataArray) {
    try {
      console.log(`🚀 执行批量调用，包含 ${callDataArray.length} 个调用`)
      
      // 打印每个调用的详细信息（用于调试）
      callDataArray.forEach((callData, index) => {
        console.log(`  调用 ${index + 1}: ${callData.slice(0, 10)}...`)
      })
      
      const txHash = await this.walletClient.writeContract({
        address: this.marketAddress,
        abi: permitNFTMarketABI,
        functionName: 'multicall',
        args: [callDataArray]
      })
      
      console.log(`✅ 批量调用成功! 交易哈希: ${txHash}`)
      return txHash
      
    } catch (error) {
      console.error(`❌ 批量调用失败:`, error.message)
      
      // 提供详细的错误诊断
      if (error.message.includes('insufficient funds')) {
        console.log('💡 可能的问题: 账户余额不足（ETH 或代币）')
      } else if (error.message.includes('allowance')) {
        console.log('💡 可能的问题: 代币授权不足')
      } else if (error.message.includes('signature')) {
        console.log('💡 可能的问题: Permit 签名无效或过期')
      } else if (error.message.includes('whitelist')) {
        console.log('💡 可能的问题: 账户不在白名单中或 Merkle 证明无效')
      }
      
      throw error
    }
  }

}



export default NFTMarket


