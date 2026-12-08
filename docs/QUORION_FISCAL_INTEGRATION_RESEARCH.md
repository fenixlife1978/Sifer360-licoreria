# QUORION fiscal devices — research and integration boundary

## Verified references
- QUORiON fiscal registers overview: https://www.quorion.com/fiscal-cash-registers-and-fiscal-laws/
- QProg programming manual (QMP software): https://quorionus.com/wp-content/uploads/2024/05/QMP_Software_QPROG.pdf
- Venezuelan authorized model list (ECRS): https://corporacionecrs.net/autorizaciones-providencias/

QUORiON describes Venezuela as a fiscal cash-register market with built-in fiscal storage. The QProg manual's fiscal printer interface/QPrint FM is a distinct PC printer feature and documents a fiscal printer port parameter; it does not establish a generic QProg.dll PC API capable of issuing Venezuelan legal invoices through a CR20/QPrint or another fiscal model.

## Safety boundary
No direct QUORION emission driver is implemented from these references alone. Before building a driver, obtain the model-specific Venezuelan integration SDK/protocol, authorized model and firmware, fiscal identity/readback API, and invoice/payment/tax encoding. Do not treat ordinary QProg programming/configuration as a fiscal invoice SDK and do not print a non-fiscal receipt as a legal invoice. Hardware tests must verify actual fiscal document number and machine serial before the app reports success.

