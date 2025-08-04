import dotenv from 'dotenv'
import NFTMarket from './nftMarket.js'
import { createPermitSignature } from './permit_signer.js'
import { getMerkleProof, isAddressWhitelisted } from './merkle_distributor.js'

dotenv.config()

/**
 * 诊断 Multicall 问题
 */
async function diagnoseMulticall() {
    try {
        console.log('🔍 开始诊断 Multicall 问题...\n')
        
        const market = new NFTMarket(process.env.BUYER_PRIVATE_KEY)
        const listingIdToBuy = BigInt(1)
        
        // 1. 获取上架详情
        console.log('📋 获取上架详情...')
        const listingDetails = await market.getListing(listingIdToBuy)
        console.log('上架详情:', {
            seller: listingDetails.seller,
            price: listingDetails.price.toString(),
            paymentToken: listingDetails.paymentToken,
            isActive: listingDetails.isActive
        })
        
        // 2. 生成 Permit 签名
        console.log('\n🔐 生成 Permit 签名...')
        const permitData = await createPermitSignature(
            process.env.BUYER_PRIVATE_KEY,
            listingDetails.paymentToken,
            market.marketAddress,
            listingDetails.price,
            60
        )
        console.log('Permit 签名生成成功!')
        
        // 3. 获取 Merkle 证明
        console.log('\n🌳 获取 Merkle 证明...')
        const merkleProof = getMerkleProof(market.account.address)
        console.log(`Merkle 证明长度: ${merkleProof.length}`)
        
        // 4. 检查账户余额
        console.log('\n💰 检查账户余额...')
        const balance = await market.getTokenBalance(listingDetails.paymentToken, market.account.address)
        console.log(`代币余额: ${balance} (需要: ${listingDetails.price})`)
        
        if (balance < listingDetails.price) {
            console.log('⚠️ 余额不足，这可能是问题原因')
        }
        
        // 5. 检查代币授权
        console.log('\n🔓 检查代币授权...')
        const allowance = await market.getTokenAllowance(
            listingDetails.paymentToken, 
            market.account.address, 
            market.marketAddress
        )
        console.log(`当前授权: ${allowance} (需要: ${listingDetails.price})`)
        
        // 6. 分析 Multicall 失败的可能原因
        console.log('\n🔍 分析 Multicall 失败原因...')
        
        // 检查常见问题
        if (allowance === BigInt(0)) {
            console.log('❌ 问题 1: 代币授权为 0，但 Permit 签名应该解决这个问题')
        }
        
        if (balance < listingDetails.price) {
            console.log('❌ 问题 2: 代币余额不足')
        } else {
            console.log('✅ 代币余额充足')
        }
        
        // 检查 Permit 签名参数
        console.log('\n🔐 Permit 签名参数检查:')
        console.log(`  owner: ${permitData.owner}`)
        console.log(`  spender: ${permitData.spender}`)
        console.log(`  value: ${permitData.value}`)
        console.log(`  deadline: ${permitData.deadline}`)
        console.log(`  v: ${permitData.v}`)
        console.log(`  r: ${permitData.r}`)
        console.log(`  s: ${permitData.s}`)
        
        // 检查签名参数是否有效
        const hasValidSignature = permitData.v && permitData.r && permitData.s &&
                                permitData.r.length === 66 && permitData.s.length === 66
        
        if (hasValidSignature) {
            console.log('✅ Permit 签名参数格式正确')
        } else {
            console.log('❌ Permit 签名参数格式错误')
        }
        
        // 7. 测试单独的 claimNFT 调用（但不实际执行，只检查参数）
        console.log('\n🎯 检查 claimNFT 调用参数...')
        console.log(`listingId: ${listingIdToBuy}`)
        console.log(`merkleProof: [${merkleProof.map(p => p.slice(0, 10) + '...').join(', ')}]`)
        
        // 8. 生成并分析批量调用数据
        console.log('\n📦 生成批量调用数据...')
        const callDataArray = await market.createPermitAndClaimData(permitData, listingIdToBuy, merkleProof)
        
        if (callDataArray) {
            console.log(`✅ 批量调用数据生成成功，包含 ${callDataArray.length} 个调用`)
            callDataArray.forEach((callData, index) => {
                console.log(`  调用 ${index + 1}: ${callData.slice(0, 10)}... (长度: ${callData.length})`)
            })
        } else {
            console.log('❌ 批量调用数据生成失败')
        }
        
    } catch (error) {
        console.error('❌ 诊断过程中出错:', error.message)
    }
}

// 运行诊断
diagnoseMulticall()
