// Stands between the Swift code and Wallet Core for Node: the same engine as in the iPhone app, in the same version.
import core from '@trustwallet/wallet-core';

const TW = await core.initWasm();
const { HDWallet, Mnemonic, AnyAddress, AnySigner, CoinType, Hash } = TW;
const [what, ...args] = process.argv.slice(2);
const eth = CoinType.ethereum;
const bytes = (hex) => Buffer.from(hex, 'hex');

const answers = {
  new: () => HDWallet.create(128, '').mnemonic(),
  valid: (phrase) => String(Mnemonic.isValid(phrase)),
  address: (phrase) => HDWallet.createWithMnemonic(phrase, '').getAddressForCoin(eth),
  key: (phrase) => Buffer.from(HDWallet.createWithMnemonic(phrase, '').getKeyForCoin(eth).data()).toString('hex'),
  usual: (address) => (AnyAddress.isValid(address, eth) ? AnyAddress.createWithString(address, eth).description() : ''),
  keccak: (hex) => Buffer.from(Hash.keccak256(bytes(hex))).toString('hex'),
  sign: (json) => {
    const i = JSON.parse(json);
    const P = core.TW ? core.TW.Ethereum.Proto : TW.Ethereum.Proto;
    const input = P.SigningInput.create({
      chainId: bytes(i.chainID), nonce: bytes(i.nonce), txMode: P.TransactionMode.Enveloped, gasLimit: bytes(i.gasLimit),
      maxFeePerGas: bytes(i.maxFeePerGas), maxInclusionFeePerGas: bytes(i.tip), toAddress: i.to, privateKey: bytes(i.key),
      transaction: { contractGeneric: { amount: bytes(i.amount), data: bytes(i.data) } }
    });
    const out = P.SigningOutput.decode(AnySigner.sign(P.SigningInput.encode(input).finish(), eth));
    if (out.error) throw new Error(out.errorMessage);
    return Buffer.from(out.encoded).toString('hex');
  }
};
process.stdout.write(answers[what](...args));
process.exit(0);
