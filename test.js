import { NFTMarket } from './nftMarket.js'
import { CONTRACT_ADDRESSES } from './address.js'
import dotenv from 'dotenv'
import { parseEther, formatEther } from 'viem'

dotenv.config()


//上架nft
async function testListNFT() {
    const privateKey = process.env.SELLER_PRIVATE_KEY
    // 检查授权
    const market = new NFTMarket(privateKey)
    const tokenId = 1
    try {
        const isApproved = await market.isApproved(
            CONTRACT_ADDRESSES.MY_ERC721,
            tokenId
        )
        if (!isApproved) {
            console.error('❌ NFT 未授权给市场合约')
            const nftContract = new NFTMarket(privateKey)
            const approve = await nftContract.approveNFT(
                CONTRACT_ADDRESSES.MY_ERC721,
                tokenId
            )
            if (approve) {
                console.log('✅ 授权成功!')
            }else{
                console.error('❌ 授权失败!')
                return
            }
        }

        console.log(`📍 测试账户: ${market.account.address}`)
        
        await market.listNFT(
            CONTRACT_ADDRESSES.MY_ERC721,
            tokenId,
            '2',
            false,
            null
        )
        
        console.log('\n✅ 上架成功!')
    } catch (error) {
        console.error('❌ 上架失败:', error.message)
    }
}

// 下架nft
async function testCancelListing() {
    const market = new NFTMarket(process.env.SELLER_PRIVATE_KEY)
    // 获取下一个listingId
    const nextListingId = await market.getNextListingId()
            
    // 修复 BigInt 运算问题
    const listingIdToCancel = nextListingId - 1n  // 使用 BigInt
    
    try {
        console.log('🧪 开始测试下架 NFT...')
        
        console.log(`📍 测试账户: ${market.account.address}`)

        console.log(`准备取消上架 ID: ${listingIdToCancel}`)
        
        await market.cancelListing(listingIdToCancel)
        
        console.log('\n✅ 下架成功!')
    } catch (error) {
        console.error('❌ 下架失败:', error.message)
    }
}

//购买nft
async function testBuyNFT() {
    try {
        const privateKey = process.env.BUYER_PRIVATE_KEY
        if (!privateKey) {
            console.error('❌ 请在 .env 文件中设置 BUYER_PRIVATE_KEY')
            console.log('示例 .env 文件内容:')
            console.log('BUYER_PRIVATE_KEY=0x你的私钥')
            return
        }

        // 检查授权
        const market = new NFTMarket(privateKey)
        const isApproved = await market.isApprovedERC20(CONTRACT_ADDRESSES.PERMIT_ERC20)
        if (!isApproved) {
            console.error('❌ WETH 未授权给市场合约')
            const approve = await market.approveERC20(CONTRACT_ADDRESSES.PERMIT_ERC20, parseEther('2'))
            if (approve) {
                console.log('✅ 授权成功!')
            }else{
                console.error('❌ 授权失败!')
                return
            }
        }
        
        console.log(`📍 测试账户: ${market.account.address}`)
        
        // 获取下一个listingId
        const nextListingId = await market.getNextListingId()
        const listingIdToBuy = nextListingId - 1n  // 使用 BigInt
        console.log(`准备购买上架 ID: ${listingIdToBuy}`)
        
        // 检查上架详情
        const listingDetails = await market.getListing(listingIdToBuy)
        if (!listingDetails || !listingDetails.isActive) {
            console.error('❌ 上架不存在或已被取消')
            return
        }
        
        
        // 检查是否是自己的上架（不能购买自己的 NFT）
        if (listingDetails.seller.toLowerCase() === market.account.address.toLowerCase()) {
            console.error('❌ 不能购买自己的 NFT')
            return
        }

        
        await market.buyNFT(listingIdToBuy)
        
        console.log('\n✅ 购买成功!')
    } catch (error) {
        console.error('❌ 购买失败:', error.message)
    }
}


// 测试 Permit + Claim 白名单购买
async function testPermitAndClaim() {
    try {
        const privateKey = process.env.BUYER_PRIVATE_KEY
        if (!privateKey) {
            console.error('❌ 请在 .env 文件中设置 BUYER_PRIVATE_KEY')
            console.log('示例 .env 文件内容:')
            console.log('BUYER_PRIVATE_KEY=0x你的私钥')
            return
        }

        const market = new NFTMarket(privateKey)
        console.log(`📍 测试账户: ${market.account.address}`)
        
        // 获取下一个listingId
        const nextListingId = await market.getNextListingId()
        const listingIdToBuy = nextListingId - 1n
        console.log(`准备使用 Permit + Claim 购买上架 ID: ${listingIdToBuy}`)
        
        // 检查上架详情
        const listingDetails = await market.getListing(listingIdToBuy)
        if (!listingDetails || !listingDetails.isActive) {
            console.error('❌ 上架不存在或已被取消')
            return
        }
        
        // 检查是否是自己的上架
        if (listingDetails.seller.toLowerCase() === market.account.address.toLowerCase()) {
            console.error('❌ 不能购买自己的 NFT')
            return
        }

        // 生成真实的 Permit 签名
        let permitData
        try {
            const { createPermitSignature } = await import('./permit_signer.js')
            
            console.log('🔐 正在生成 ERC20 Permit 签名...')
            permitData = await createPermitSignature(
                process.env.BUYER_PRIVATE_KEY,
                listingDetails.paymentToken, // 使用上架的支付代币
                CONTRACT_ADDRESSES.NFT_MARKET, // 授权给市场合约
                listingDetails.price, // 授权金额等于 NFT 价格
                60 // 1小时过期
            )
            
            console.log('✅ Permit 签名生成成功!')
            
        } catch (error) {
            console.error('❌ 生成 Permit 签名失败:', error.message)
            return
        }
        
        // 获取真实的 Merkle 证明
        let merkleProof = []
        try {
            // 导入 Merkle 分发器函数
            const { getMerkleProof, isAddressWhitelisted } = await import('./merkle_distributor.js')
            
            // 检查账户是否在白名单中
            const isWhitelisted = isAddressWhitelisted(market.account.address)
            if (!isWhitelisted) {
                console.error(`❌ 账户 ${market.account.address} 不在白名单中`)
                return
            }
            
            // 获取 Merkle 证明
            merkleProof = getMerkleProof(market.account.address)
            console.log(`✅ 获取到 Merkle 证明，长度: ${merkleProof.length}`)
        } catch (error) {
            console.error('❌ 获取 Merkle 证明失败:', error.message)
            return
        }
        
        console.log('✅ 所有数据已准备完成:')
        console.log('  ✅ ERC20 Permit 签名 - 真实 EIP-712 签名')
        console.log('  ✅ Merkle 证明 - 从白名单系统获取')
        console.log('  ✅ 账户白名单状态 - 已验证\n')
        
        // 执行 Permit + Claim
        const callDataArray = await market.createPermitAndClaimData(permitData, listingIdToBuy, merkleProof)

        if (!callDataArray) {
            console.error('❌ 生成批量调用数据失败')
            return
        }

        // 执行批量调用
        const txHash = await market.multicall(callDataArray)
        console.log(`✅ Permit + Claim 批量调用成功! 交易哈希: ${txHash}`)
        
        console.log('\n✅ Permit + Claim 测试完成!')
    } catch (error) {
        console.error('❌ Permit + Claim 失败:', error.message)
        console.log('\n💡 常见问题:')
        console.log('  1. Permit 签名无效 - 需要用户真实签名')
        console.log('  2. Merkle 证明无效 - 需要正确的白名单证明')
        console.log('  3. 账户不在白名单中 - 检查白名单资格')
    }
}


// 测试 Permit + Buy
async function testPermitAndBuy() {
    try {
        const privateKey = process.env.BUYER_PRIVATE_KEY
        if (!privateKey) {
            console.error('❌ 请在 .env 文件中设置 BUYER_PRIVATE_KEY')
            console.log('示例 .env 文件内容:')
            console.log('BUYER_PRIVATE_KEY=0x你的私钥')
            return
        }

        const market = new NFTMarket(privateKey)
        console.log(`📍 测试账户: ${market.account.address}`)
        
        // 获取下一个listingId
        const nextListingId = await market.getNextListingId()
        const listingIdToBuy = nextListingId - 1n
        console.log(`准备使用 Permit + Buy 购买上架 ID: ${listingIdToBuy}`)
        
        // 检查上架详情
        const listingDetails = await market.getListing(listingIdToBuy)
        if (!listingDetails || !listingDetails.isActive) {
            console.error('❌ 上架不存在或已被取消')
            return
        }
        
        // 检查是否是自己的上架
        if (listingDetails.seller.toLowerCase() === market.account.address.toLowerCase()) {
            console.error('❌ 不能购买自己的 NFT')
            return
        }

        // 生成真实的 Permit 签名
        let permitData
        try {
            const { createPermitSignature } = await import('./permit_signer.js')
            
            console.log('🔐 正在生成 ERC20 Permit 签名...')
            permitData = await createPermitSignature(
                process.env.BUYER_PRIVATE_KEY,
                listingDetails.paymentToken, // 使用上架的支付代币
                CONTRACT_ADDRESSES.NFT_MARKET, // 授权给市场合约
                listingDetails.price, // 授权金额等于 NFT 价格
                60 // 1小时过期
            )
            
            console.log('✅ Permit 签名生成成功!')
            
        } catch (error) {
            console.error('❌ 生成 Permit 签名失败:', error.message)
            return
        }
        
        // 获取真实的 Merkle 证明
        let merkleProof = []
        try {
            // 导入 Merkle 分发器函数
            const { getMerkleProof, isAddressWhitelisted } = await import('./merkle_distributor.js')
            
            // 检查账户是否在白名单中
            const isWhitelisted = isAddressWhitelisted(market.account.address)
            if (!isWhitelisted) {
                console.error(`❌ 账户 ${market.account.address} 不在白名单中`)
                return
            }
            
            // 获取 Merkle 证明
            merkleProof = getMerkleProof(market.account.address)
            console.log(`✅ 获取到 Merkle 证明，长度: ${merkleProof.length}`)
        } catch (error) {
            console.error('❌ 获取 Merkle 证明失败:', error.message)
            return
        }
        
        console.log('✅ 所有数据已准备完成:')
        console.log('  ✅ ERC20 Permit 签名 - 真实 EIP-712 签名')
        console.log('  ✅ 账户白名单状态 - 已验证\n')
        
        // 执行 Permit + Buy
        const callDataArray = await market.createPermitAndBuyData(permitData, listingIdToBuy)

        if (!callDataArray) {
            console.error('❌ 生成批量调用数据失败')
            return
        }

        // 执行批量调用
        const txHash = await market.multicall(callDataArray)
        console.log(`✅ Permit + Buy 批量调用成功! 交易哈希: ${txHash}`)
        
        console.log('\n✅ Permit + Buy 测试完成!')
    } catch (error) {
        console.error('❌ Permit + Buy 失败:', error.message)
        console.log('\n💡 常见问题:')
        console.log('  1. Permit 签名无效 - 需要用户真实签名')
    }
}

async function testCheckERC20Approved() {
    // 检查授权
    const market = new NFTMarket(process.env.BUYER_PRIVATE_KEY)
    const isApproved = await market.isApprovedERC20(CONTRACT_ADDRESSES.PERMIT_ERC20)
    if (!isApproved) {
        console.error('❌ WETH 未授权给市场合约')
        const approve = await market.approveERC20(CONTRACT_ADDRESSES.PERMIT_ERC20, parseEther('2'))
        if (approve) {
            console.log('✅ 授权成功!')
        }else{
            console.error('❌ 授权失败!')
            return
        }
    }
}    

async function testClaimNFT() {
    const market = new NFTMarket(process.env.BUYER_PRIVATE_KEY)
    const listingIdToClaim = await market.getNextListingId() - 1n
    const claim = await market.claimNFT(listingIdToClaim)
    if (claim) {
        console.log('✅ Claim NFT 成功!')
    }else{
        console.error('❌ Claim NFT 失败!')
        return
    }
}

// 运行测试

// testListNFT()
// testCheckERC20Approved()
// testCancelListing()
// testBuyNFT()
testPermitAndClaim()

// testPermitAndBuy()