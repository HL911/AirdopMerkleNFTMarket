import { privateKeyToAccount } from 'viem/accounts'
import { sepolia } from 'viem/chains'
import { createPublicClient, http } from 'viem'
import { CONTRACT_ADDRESSES } from './address.js'
import permitERC20ABI from './abi/PermitERC20.json' assert { type: 'json' }

/**
 * ERC20 Permit 签名器
 * 用于生成 EIP-712 签名，支持 ERC20 Permit 功能
 */
export class PermitSigner {
  constructor(privateKey) {
    this.account = privateKeyToAccount(privateKey)
    this.publicClient = createPublicClient({
      chain: sepolia,
      transport: http()
    })
  }

  /**
   * 获取 ERC20 代币的 DOMAIN_SEPARATOR
   * @param {string} tokenAddress - ERC20 代币合约地址
   * @returns {Promise<string>} DOMAIN_SEPARATOR
   */
  async getDomainSeparator(tokenAddress) {
    try {
      const domainSeparator = await this.publicClient.readContract({
        address: tokenAddress,
        abi: permitERC20ABI,
        functionName: 'DOMAIN_SEPARATOR'
      })
      return domainSeparator
    } catch (error) {
      console.error('❌ 获取 DOMAIN_SEPARATOR 失败:', error.message)
      throw error
    }
  }

  /**
   * 获取 ERC20 代币的 nonces
   * @param {string} tokenAddress - ERC20 代币合约地址
   * @param {string} owner - 代币拥有者地址
   * @returns {Promise<bigint>} nonce 值
   */
  async getNonce(tokenAddress, owner) {
    try {
      const nonce = await this.publicClient.readContract({
        address: tokenAddress,
        abi: permitERC20ABI,
        functionName: 'nonces',
        args: [owner]
      })
      return nonce
    } catch (error) {
      console.error('❌ 获取 nonce 失败:', error.message)
      throw error
    }
  }

  /**
   * 获取 ERC20 代币信息
   * @param {string} tokenAddress - ERC20 代币合约地址
   * @returns {Promise<Object>} 代币信息
   */
  async getTokenInfo(tokenAddress) {
    try {
      const [name, version] = await Promise.all([
        this.publicClient.readContract({
          address: tokenAddress,
          abi: permitERC20ABI,
          functionName: 'name'
        }),
        // 大多数 ERC20 Permit 代币的版本是 "1"
        Promise.resolve("1")
      ])

      return { name, version }
    } catch (error) {
      console.error('❌ 获取代币信息失败:', error.message)
      throw error
    }
  }

  /**
   * 生成 ERC20 Permit 签名
   * @param {Object} permitParams - Permit 参数
   * @param {string} permitParams.tokenAddress - ERC20 代币合约地址
   * @param {string} permitParams.spender - 被授权者地址
   * @param {bigint} permitParams.value - 授权金额
   * @param {bigint} permitParams.deadline - 过期时间戳
   * @returns {Promise<Object>} 包含签名的 Permit 数据
   */
  async signPermit({ tokenAddress, spender, value, deadline }) {
    try {
      console.log('🔐 开始生成 ERC20 Permit 签名...')
      console.log(`  代币地址: ${tokenAddress}`)
      console.log(`  授权给: ${spender}`)
      console.log(`  授权金额: ${value}`)
      console.log(`  过期时间: ${deadline}`)

      // 获取代币信息和 nonce
      const [tokenInfo, nonce] = await Promise.all([
        this.getTokenInfo(tokenAddress),
        this.getNonce(tokenAddress, this.account.address)
      ])

      console.log(`  代币名称: ${tokenInfo.name}`)
      console.log(`  当前 nonce: ${nonce}`)

      // EIP-712 域分隔符
      const domain = {
        name: tokenInfo.name,
        version: tokenInfo.version,
        chainId: sepolia.id,
        verifyingContract: tokenAddress
      }

      // EIP-712 类型定义
      const types = {
        Permit: [
          { name: 'owner', type: 'address' },
          { name: 'spender', type: 'address' },
          { name: 'value', type: 'uint256' },
          { name: 'nonce', type: 'uint256' },
          { name: 'deadline', type: 'uint256' }
        ]
      }

      // 要签名的数据
      const message = {
        owner: this.account.address,
        spender,
        value,
        nonce,
        deadline
      }

      console.log('📝 签名数据:', message)

      // 生成签名
      const signature = await this.account.signTypedData({
        domain,
        types,
        primaryType: 'Permit',
        message
      })

      // 解析签名
      const r = signature.slice(0, 66)
      const s = '0x' + signature.slice(66, 130)
      const v = parseInt(signature.slice(130, 132), 16)

      const permitData = {
        owner: this.account.address,
        spender,
        value,
        deadline,
        v,
        r,
        s,
        nonce // 额外返回 nonce 用于调试
      }

      console.log('✅ Permit 签名生成成功!')
      console.log(`  v: ${v}`)
      console.log(`  r: ${r}`)
      console.log(`  s: ${s}`)

      return permitData

    } catch (error) {
      console.error('❌ 生成 Permit 签名失败:', error.message)
      throw error
    }
  }

  /**
   * 验证 Permit 签名（可选功能）
   * @param {Object} permitData - Permit 数据
   * @param {string} tokenAddress - ERC20 代币合约地址
   * @returns {Promise<boolean>} 验证结果
   */
  async verifyPermit(permitData, tokenAddress) {
    try {
      // 这里可以通过调用合约的 permit 函数来验证签名
      // 但为了避免实际执行，我们只做基本检查
      const isValid = 
        permitData.owner === this.account.address &&
        permitData.v >= 27 && permitData.v <= 28 &&
        permitData.r && permitData.r.length === 66 &&
        permitData.s && permitData.s.length === 66

      console.log(`🔍 Permit 签名验证: ${isValid ? '✅ 有效' : '❌ 无效'}`)
      return isValid

    } catch (error) {
      console.error('❌ 验证 Permit 签名失败:', error.message)
      return false
    }
  }
}

/**
 * 便捷函数：为指定代币生成 Permit 签名
 * @param {string} privateKey - 私钥
 * @param {string} tokenAddress - ERC20 代币合约地址
 * @param {string} spender - 被授权者地址
 * @param {bigint} value - 授权金额
 * @param {number} expiryMinutes - 过期时间（分钟，默认60分钟）
 * @returns {Promise<Object>} Permit 数据
 */
export async function createPermitSignature(
  privateKey, 
  tokenAddress, 
  spender, 
  value, 
  expiryMinutes = 60
) {
  const signer = new PermitSigner(privateKey)
  const deadline = BigInt(Math.floor(Date.now() / 1000) + expiryMinutes * 60)
  
  return await signer.signPermit({
    tokenAddress,
    spender,
    value,
    deadline
  })
}

/**
 * 测试函数
 */
export async function testPermitSigner() {
  try {
    console.log('🧪 测试 Permit 签名器...\n')
    
    // 使用环境变量中的私钥
    const privateKey = process.env.BUYER_PRIVATE_KEY
    if (!privateKey) {
      console.error('❌ 请设置 BUYER_PRIVATE_KEY 环境变量')
      return
    }

    const permitData = await createPermitSignature(
      privateKey,
      CONTRACT_ADDRESSES.PERMIT_ERC20, // 使用项目中的 ERC20 代币
      CONTRACT_ADDRESSES.NFT_MARKET,   // 授权给 NFT 市场合约
      BigInt(10**18), // 授权 1 个代币
      60 // 1小时过期
    )

    console.log('\n📋 生成的 Permit 数据:')
    console.log(JSON.stringify(permitData, (key, value) => 
      typeof value === 'bigint' ? value.toString() : value, 2
    ))

    return permitData

  } catch (error) {
    console.error('❌ 测试失败:', error.message)
  }
}

// 如果直接运行此文件，执行测试
if (import.meta.url === `file://${process.argv[1]}`) {
  testPermitSigner()
}
