import { toHex, encodePacked, keccak256 } from 'viem';
import { MerkleTree } from "merkletreejs";

/**
 * 默认白名单用户列表
 */
export const DEFAULT_WHITELIST = [
  "0x4B02cF9c2B8a8eddE9c21670E1C75Ab2bEaa7816",
  "0x8f5d0e2aaC23445B2AE2B5b47624899540DFA109",
  "0x400c877F34C7bB4573B611384B4b7aA72b4379De",
  "0x7B007F06FF0e3F35A33CB198c595a4F5fdB8e48C",
  "0xf39Fd6e51aad88F6F4ce6aB8827279cffFb92266",
];

/**
 * 创建 Merkle 树
 * @param {string[]} addresses - 地址列表
 * @returns {MerkleTree} Merkle 树实例
 */
export function createMerkleTree(addresses = DEFAULT_WHITELIST) {
  // 将地址编码为叶子节点
  const elements = addresses.map((address) =>
    keccak256(encodePacked(["address"], [address]))
  );
  
  // 创建 Merkle 树
  const merkleTree = new MerkleTree(elements, keccak256, { sort: true });
  
  return merkleTree;
}

/**
 * 获取 Merkle 根
 * @param {string[]} addresses - 地址列表
 * @returns {string} Merkle 根的十六进制字符串
 */
export function getMerkleRoot(addresses = DEFAULT_WHITELIST) {
  const merkleTree = createMerkleTree(addresses);
  return merkleTree.getHexRoot();
}

/**
 * 获取指定地址的 Merkle 证明
 * @param {string} address - 要获取证明的地址
 * @param {string[]} addresses - 完整的地址列表
 * @returns {string[]} Merkle 证明数组
 */
export function getMerkleProof(address, addresses = DEFAULT_WHITELIST) {
  // 检查地址是否在白名单中
  if (!addresses.includes(address)) {
    throw new Error(`地址 ${address} 不在白名单中`);
  }
  
  const merkleTree = createMerkleTree(addresses);
  const leaf = keccak256(encodePacked(["address"], [address]));
  
  return merkleTree.getHexProof(leaf);
}

/**
 * 验证 Merkle 证明
 * @param {string} address - 要验证的地址
 * @param {string[]} proof - Merkle 证明
 * @param {string} root - Merkle 根
 * @returns {boolean} 验证结果
 */
export function verifyMerkleProof(address, proof, root) {
  const leaf = keccak256(encodePacked(["address"], [address]));
  return MerkleTree.verify(proof, leaf, root, keccak256, { sortPairs: true });
}

/**
 * 获取完整的白名单信息
 * @param {string[]} addresses - 地址列表
 * @returns {Object} 包含根、所有地址的证明等信息
 */
export function getWhitelistInfo(addresses = DEFAULT_WHITELIST) {
  const merkleTree = createMerkleTree(addresses);
  const root = merkleTree.getHexRoot();
  
  const proofs = {};
  addresses.forEach(address => {
    const leaf = keccak256(encodePacked(["address"], [address]));
    proofs[address] = merkleTree.getHexProof(leaf);
  });
  
  return {
    root,
    addresses,
    proofs,
    totalAddresses: addresses.length
  };
}

/**
 * 检查地址是否在白名单中
 * @param {string} address - 要检查的地址
 * @param {string[]} addresses - 地址列表
 * @returns {boolean} 是否在白名单中
 */
export function isAddressWhitelisted(address, addresses = DEFAULT_WHITELIST) {
  return addresses.map(addr => addr.toLowerCase()).includes(address.toLowerCase());
}

// 测试示例函数
export function testMerkleDistributor() {
  console.log('🌳 Merkle 分发器测试\n');
  
  // 获取 Merkle 根
  const root = getMerkleRoot();
  console.log('📋 Merkle 根:', root);
  
  // 获取第一个地址的证明
  const testAddress = DEFAULT_WHITELIST[0];
  console.log('\n🔍 测试地址:', testAddress);
  
  try {
    const proof = getMerkleProof(testAddress);
    console.log('✅ Merkle 证明:', proof);
    
    // 验证证明
    const isValid = verifyMerkleProof(testAddress, proof, root);
    console.log('🔐 证明验证结果:', isValid ? '✅ 有效' : '❌ 无效');
    
    // 检查白名单状态
    const isWhitelisted = isAddressWhitelisted(testAddress);
    console.log('📝 白名单状态:', isWhitelisted ? '✅ 在白名单中' : '❌ 不在白名单中');
    
  } catch (error) {
    console.error('❌ 错误:', error.message);
  }
  
  // 获取完整白名单信息
  console.log('\n📊 完整白名单信息:');
  const whitelistInfo = getWhitelistInfo();
  console.log(`总地址数: ${whitelistInfo.totalAddresses}`);
  console.log('所有地址的证明已生成 ✅');
  
  return {
    root,
    testAddress,
    proof: getMerkleProof(testAddress),
    whitelistInfo
  };
}


console.log(getMerkleRoot())