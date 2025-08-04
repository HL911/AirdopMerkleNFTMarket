// SPDX-License-Identifier: MIT
pragma solidity ^0.8.0;

/**
 * @dev Permit数据结构
 */
struct PermitData {
    address owner;
    address spender;
    uint256 value;
    uint256 deadline;
    uint8 v;
    bytes32 r;
    bytes32 s;
}

/**
 * @title MulticallHelper
 * @dev 用于封装multicall调用的辅助合约
 */
contract MulticallHelper {
    /**
     * @dev 编码permitPrePay函数调用数据
     * @param owner 代币所有者
     * @param spender 被授权者
     * @param value 授权金额
     * @param deadline 截止时间
     * @param v 签名参数v
     * @param r 签名参数r
     * @param s 签名参数s
     * @return 编码后的调用数据
     */
    function encodePermitPrePay(
        address owner,
        address spender,
        uint256 value,
        uint256 deadline,
        uint8 v,
        bytes32 r,
        bytes32 s
    ) external pure returns (bytes memory) {
        return abi.encodeWithSignature(
            "permitPrePay(address,address,uint256,uint256,uint8,bytes32,bytes32)",
            owner,
            spender,
            value,
            deadline,
            v,
            r,
            s
        );
    }
    
    /**
     * @dev 编码claimNFT函数调用数据
     * @param listingId NFT ID
     * @param merkleProof Merkle证明
     * @return 编码后的调用数据
     */
    function encodeClaimNFT(
        uint256 listingId,
        bytes32[] calldata merkleProof
    ) external pure returns (bytes memory) {
        return abi.encodeWithSignature(
            "claimNFT(bytes32[],uint256)",
            merkleProof,
            listingId
        );
    }
    
    /**
     * @dev 编码buy函数调用数据
     * @param listingId NFT ID
     * @return 编码后的调用数据
     */
    function encodeBuy(uint256 listingId) external pure returns (bytes memory) {
        return abi.encodeWithSignature("buy(uint256)", listingId);
    }
    
    /**
     * @dev 编码list函数调用数据
     * @param _nftContract NFT合约地址
     * @param _tokenId NFT ID
     * @param _price 价格
     * @param _paymentToken 支付代币
     * @param _whitelistOnly 是否仅限白名单
     * @return 编码后的调用数据
     */
    function encodeList(address _nftContract, uint256 _tokenId, uint256 _price, address _paymentToken, bool _whitelistOnly) external pure returns (bytes memory) {
        return abi.encodeWithSignature("list(address,uint256,uint256,address,bool)", _nftContract, _tokenId, _price, _paymentToken, _whitelistOnly);
    }
    
    /**
     * @dev 创建permit + claimNFT的multicall数据
     * @param permitData permit授权数据
     * @param listingId NFT ID
     * @param merkleProof Merkle证明
     * @return 编码后的multicall数据数组
     */
    function createPermitAndClaimData(
        PermitData calldata permitData,
        uint256 listingId,
        bytes32[] calldata merkleProof
    ) external pure returns (bytes[] memory) {
        bytes[] memory calls = new bytes[](2);
        
        // 第一个调用：permitPrePay
        calls[0] = abi.encodeWithSignature(
            "permitPrePay(address,address,uint256,uint256,uint8,bytes32,bytes32)",
            permitData.owner,
            permitData.spender,
            permitData.value,
            permitData.deadline,
            permitData.v,
            permitData.r,
            permitData.s
        );
        
        // 第二个调用：claimNFT
        calls[1] = abi.encodeWithSignature(
            "claimNFT(bytes32[],uint256)",
            merkleProof,
            listingId
        );
        
        return calls;
    }
    
    /**
     * @dev 创建permit + buy的multicall数据
     * @param permitData permit授权数据
     * @param listingId NFT ID
     * @return 编码后的multicall数据数组
     */
    function createPermitAndBuyData(
        PermitData calldata permitData,
        uint256 listingId
    ) external pure returns (bytes[] memory) {
        bytes[] memory calls = new bytes[](2);
        
        // 第一个调用：permitPrePay
        calls[0] = abi.encodeWithSignature(
            "permitPrePay(address,address,uint256,uint256,uint8,bytes32,bytes32)",
            permitData.owner,
            permitData.spender,
            permitData.value,
            permitData.deadline,
            permitData.v,
            permitData.r,
            permitData.s
        );
        
        // 第二个调用：buy
        calls[1] = abi.encodeWithSignature("buy(uint256)", listingId);
        
        return calls;
    }
    
}