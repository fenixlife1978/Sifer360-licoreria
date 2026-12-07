'use strict';
const CATALOG_VERSION='2026.12.07';
const DRIVERS=Object.freeze([
 {id:'hka-ve',brand:'The Factory HKA',models:['HKA80','HKA112','HKA80PP9','HKA112PP9','Bixolon SRP-350 (fiscal HKA; confirmar variante)'],architecture:'vendor-sdk',bridgeRequired:true,officialSource:'https://thefactoryhka.com/ve/',sdkFiles:['TfhkaNet.dll','tfhkaif.dll','IntTFHKA.exe'],connectionTypes:['serial','usb-virtual-com'],packageDownload:'manual-vendor-download',verifiedPackage:false},
 {id:'bematech-ve',brand:'Bematech',models:['MP-4000 TH FI','MP-4200 TH FI'],architecture:'vendor-sdk',bridgeRequired:true,officialSource:'https://posvenezuela.com/descargas-mp4200/',sdkFiles:['BemaFI32.dll','BemaFI64.dll'],connectionTypes:['serial','usb-virtual-com'],packageDownload:'manual-vendor-download',verifiedPackage:false},
 {id:'epson-fiscal',brand:'Epson Fiscal',models:['Confirmar modelo y país'],architecture:'vendor-sdk',bridgeRequired:true,officialSource:'https://epson.com.ve/developers-products',sdkFiles:['EpsonFiscalInterface.dll'],connectionTypes:['vendor-defined'],packageDownload:'request-vendor-access',verifiedPackage:false},
 {id:'quorion-fiscal',brand:'Quorion',models:['Confirmar modelo fiscal'],architecture:'vendor-sdk',bridgeRequired:true,officialSource:'https://quorionus.com/downloads/',sdkFiles:[],connectionTypes:['vendor-defined'],packageDownload:'confirm-sdk-with-distributor',verifiedPackage:false},
 {id:'aclas-fiscal',brand:'Aclas',models:['Confirmar modelo fiscal'],architecture:'vendor-sdk',bridgeRequired:true,officialSource:'https://www.aclas.com/',sdkFiles:[],connectionTypes:['vendor-defined'],packageDownload:'confirm-sdk-with-distributor',verifiedPackage:false},
 {id:'pnp-native',brand:'Desarrollos PNP',models:['PF-SUNMI','PF-220A','PF-220DA','PF-220II','PF-300A','PF-300II','PF-950A','PF-675A','PFT88A'],architecture:'native-serial',bridgeRequired:false,officialSource:'https://desarrollospnp.com/archivos/',sdkFiles:[],connectionTypes:['serial','usb-cdc','wifi'],packageDownload:'native-adapter',verifiedPackage:'protocol-implementation-present; physical model validation required'}
]);
function list(){return {catalogVersion:CATALOG_VERSION,updatedAt:new Date().toISOString(),drivers:DRIVERS};}
function get(id){const d=DRIVERS.find(x=>x.id===id);if(!d)throw new Error('Driver fiscal no catalogado.');return d;}
module.exports={list,get};