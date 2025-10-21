(define-constant ERR-NOT-AUTHORIZED u100)
(define-constant ERR-INVALID-DATA-HASH u101)
(define-constant ERR-INVALID-REPORT-TYPE u102)
(define-constant ERR-INVALID-PERIOD u103)
(define-constant ERR-INVALID-METRICS u104)
(define-constant ERR-INVALID-TIMESTAMP u105)
(define-constant ERR-LOG-ALREADY-EXISTS u106)
(define-constant ERR-LOG-NOT-FOUND u107)
(define-constant ERR-INVALID-COMPANY-ID u108)
(define-constant ERR-AUTHORITY-NOT-VERIFIED u109)
(define-constant ERR-INVALID-EMISSION-LEVEL u110)
(define-constant ERR-INVALID-WASTE-AMOUNT u111)
(define-constant ERR-LOG-UPDATE-NOT-ALLOWED u112)
(define-constant ERR-INVALID-UPDATE-PARAM u113)
(define-constant ERR-MAX-LOGS-EXCEEDED u114)
(define-constant ERR-INVALID-LOG-STATUS u115)
(define-constant ERR-INVALID-VERIFIER u116)
(define-constant ERR-INVALID-SIGNATURE u117)
(define-constant ERR-INVALID-LOCATION u118)
(define-constant ERR-INVALID-CURRENCY u119)
(define-constant ERR-INVALID-COMPLIANCE-STANDARD u120)
(define-data-var next-log-id uint u0)
(define-data-var max-logs uint u10000)
(define-data-var submission-fee uint u500)
(define-data-var authority-contract (optional principal) none)
(define-map logs
  uint
  {
    company-id: uint,
    data-hash: (buff 32),
    report-type: (string-utf8 50),
    period-start: uint,
    period-end: uint,
    metrics: (string-utf8 200),
    timestamp: uint,
    submitter: principal,
    status: bool,
    emission-level: uint,
    waste-amount: uint,
    location: (string-utf8 100),
    currency: (string-utf8 20),
    compliance-standard: (string-utf8 50)
  }
)
(define-map logs-by-hash
  (buff 32)
  uint)
(define-map log-updates
  uint
  {
    update-metrics: (string-utf8 200),
    update-emission-level: uint,
    update-waste-amount: uint,
    update-timestamp: uint,
    updater: principal
  }
)
(define-read-only (get-log (id uint))
  (map-get? logs id)
)
(define-read-only (get-log-updates (id uint))
  (map-get? log-updates id)
)
(define-read-only (is-log-registered (hash (buff 32)))
  (is-some (map-get? logs-by-hash hash))
)
(define-private (validate-data-hash (hash (buff 32)))
  (if (is-eq (len hash) u32)
      (ok true)
      (err ERR-INVALID-DATA-HASH))
)
(define-private (validate-report-type (type (string-utf8 50)))
  (if (and (> (len type) u0) (<= (len type) u50))
      (ok true)
      (err ERR-INVALID-REPORT-TYPE))
)
(define-private (validate-period (start uint) (end uint))
  (if (and (> start u0) (> end start))
      (ok true)
      (err ERR-INVALID-PERIOD))
)
(define-private (validate-metrics (metrics (string-utf8 200)))
  (if (<= (len metrics) u200)
      (ok true)
      (err ERR-INVALID-METRICS))
)
(define-private (validate-timestamp (ts uint))
  (if (>= ts block-height)
      (ok true)
      (err ERR-INVALID-TIMESTAMP))
)
(define-private (validate-company-id (id uint))
  (if (> id u0)
      (ok true)
      (err ERR-INVALID-COMPANY-ID))
)
(define-private (validate-emission-level (level uint))
  (if (>= level u0)
      (ok true)
      (err ERR-INVALID-EMISSION-LEVEL))
)
(define-private (validate-waste-amount (amount uint))
  (if (>= amount u0)
      (ok true)
      (err ERR-INVALID-WASTE-AMOUNT))
)
(define-private (validate-location (loc (string-utf8 100)))
  (if (and (> (len loc) u0) (<= (len loc) u100))
      (ok true)
      (err ERR-INVALID-LOCATION))
)
(define-private (validate-currency (cur (string-utf8 20)))
  (if (or (is-eq cur u"STX") (is-eq cur u"USD") (is-eq cur u"BTC"))
      (ok true)
      (err ERR-INVALID-CURRENCY))
)
(define-private (validate-compliance-standard (std (string-utf8 50)))
  (if (or (is-eq std u"ISO14001") (is-eq std u"EUETS") (is-eq std u"RE100"))
      (ok true)
      (err ERR-INVALID-COMPLIANCE-STANDARD))
)
(define-private (validate-principal (p principal))
  (if (not (is-eq p 'SP000000000000000000002Q6VF78))
      (ok true)
      (err ERR-NOT-AUTHORIZED))
)
(define-public (set-authority-contract (contract-principal principal))
  (begin
    (try! (validate-principal contract-principal))
    (asserts! (is-none (var-get authority-contract)) (err ERR-AUTHORITY-NOT-VERIFIED))
    (var-set authority-contract (some contract-principal))
    (ok true)
  )
)
(define-public (set-max-logs (new-max uint))
  (begin
    (asserts! (> new-max u0) (err ERR-MAX-LOGS-EXCEEDED))
    (asserts! (is-some (var-get authority-contract)) (err ERR-AUTHORITY-NOT-VERIFIED))
    (var-set max-logs new-max)
    (ok true)
  )
)
(define-public (set-submission-fee (new-fee uint))
  (begin
    (asserts! (>= new-fee u0) (err ERR-INVALID-UPDATE-PARAM))
    (asserts! (is-some (var-get authority-contract)) (err ERR-AUTHORITY-NOT-VERIFIED))
    (var-set submission-fee new-fee)
    (ok true)
  )
)
(define-public (submit-log
  (company-id uint)
  (data-hash (buff 32))
  (report-type (string-utf8 50))
  (period-start uint)
  (period-end uint)
  (metrics (string-utf8 200))
  (emission-level uint)
  (waste-amount uint)
  (location (string-utf8 100))
  (currency (string-utf8 20))
  (compliance-standard (string-utf8 50))
)
  (let (
        (next-id (var-get next-log-id))
        (current-max (var-get max-logs))
        (authority (var-get authority-contract))
      )
    (asserts! (< next-id current-max) (err ERR-MAX-LOGS-EXCEEDED))
    (try! (validate-company-id company-id))
    (try! (validate-data-hash data-hash))
    (try! (validate-report-type report-type))
    (try! (validate-period period-start period-end))
    (try! (validate-metrics metrics))
    (try! (validate-emission-level emission-level))
    (try! (validate-waste-amount waste-amount))
    (try! (validate-location location))
    (try! (validate-currency currency))
    (try! (validate-compliance-standard compliance-standard))
    (asserts! (is-none (map-get? logs-by-hash data-hash)) (err ERR-LOG-ALREADY-EXISTS))
    (let ((authority-recipient (unwrap! authority (err ERR-AUTHORITY-NOT-VERIFIED))))
      (try! (stx-transfer? (var-get submission-fee) tx-sender authority-recipient))
    )
    (map-set logs next-id
      {
        company-id: company-id,
        data-hash: data-hash,
        report-type: report-type,
        period-start: period-start,
        period-end: period-end,
        metrics: metrics,
        timestamp: block-height,
        submitter: tx-sender,
        status: false,
        emission-level: emission-level,
        waste-amount: waste-amount,
        location: location,
        currency: currency,
        compliance-standard: compliance-standard
      }
    )
    (map-set logs-by-hash data-hash next-id)
    (var-set next-log-id (+ next-id u1))
    (print { event: "log-submitted", id: next-id })
    (ok next-id)
  )
)
(define-public (update-log
  (log-id uint)
  (update-metrics (string-utf8 200))
  (update-emission-level uint)
  (update-waste-amount uint)
)
  (let ((log (map-get? logs log-id)))
    (match log
      l
        (begin
          (asserts! (is-eq (get submitter l) tx-sender) (err ERR-NOT-AUTHORIZED))
          (try! (validate-metrics update-metrics))
          (try! (validate-emission-level update-emission-level))
          (try! (validate-waste-amount update-waste-amount))
          (map-set logs log-id
            (merge l {
              metrics: update-metrics,
              emission-level: update-emission-level,
              waste-amount: update-waste-amount,
              timestamp: block-height
            })
          )
          (map-set log-updates log-id
            {
              update-metrics: update-metrics,
              update-emission-level: update-emission-level,
              update-waste-amount: update-waste-amount,
              update-timestamp: block-height,
              updater: tx-sender
            }
          )
          (print { event: "log-updated", id: log-id })
          (ok true)
        )
      (err ERR-LOG-NOT-FOUND)
    )
  )
)
(define-public (get-log-count)
  (ok (var-get next-log-id))
)
(define-public (check-log-existence (hash (buff 32)))
  (ok (is-log-registered hash))
)