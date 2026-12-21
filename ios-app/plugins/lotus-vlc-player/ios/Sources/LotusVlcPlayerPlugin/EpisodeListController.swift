import UIKit

/// Popis epizoda sezone unutar playera (list s dna zaslona): tinta, slike epizoda,
/// a kad slike nema, zamućeni plakat serije s velikim brojem epizode.
final class EpisodeListController: UITableViewController {
    var onPick: ((VlcEpisode) -> Void)?
    var onDismiss: (() -> Void)?
    private let episodes: [VlcEpisode]
    private let current: String?
    private let artwork: URL?

    init(episodes: [VlcEpisode], current: String?, artwork: URL?) {
        self.episodes = episodes
        self.current = current
        self.artwork = artwork
        super.init(style: .plain)
    }

    required init?(coder: NSCoder) { fatalError("init(coder:) nije podržan") }

    override func viewDidLoad() {
        super.viewDidLoad()
        view.backgroundColor = EpisodeCell.ink
        tableView.backgroundColor = EpisodeCell.ink
        tableView.separatorStyle = .none
        tableView.register(EpisodeCell.self, forCellReuseIdentifier: "ep")
        tableView.rowHeight = 100
        tableView.contentInset = UIEdgeInsets(top: 4, left: 0, bottom: 16, right: 0)

        let bar = UINavigationBarAppearance()
        bar.configureWithOpaqueBackground()
        bar.backgroundColor = EpisodeCell.ink
        bar.shadowColor = .clear
        bar.titleTextAttributes = [.font: UIFont.systemFont(ofSize: 17, weight: .semibold), .foregroundColor: EpisodeCell.ivory]
        navigationItem.standardAppearance = bar
        navigationItem.scrollEdgeAppearance = bar
        navigationItem.compactAppearance = bar

        let done = episodes.filter { $0.watched }.count
        title = "Epizode"
        let count = UILabel()
        count.text = "\(done)/\(episodes.count) pogledano"
        count.font = .systemFont(ofSize: 13, weight: .semibold)
        count.textColor = EpisodeCell.ivory.withAlphaComponent(0.5)
        let left = UIBarButtonItem(customView: count)
        let close = UIBarButtonItem(image: UIImage(systemName: "xmark"), primaryAction: UIAction { [weak self] _ in
            self?.dismiss(animated: true) { self?.onDismiss?() }
        })
        close.tintColor = EpisodeCell.ivory
        close.accessibilityLabel = "Zatvori"
        #if compiler(>=6.2)
        // broj pogledanih nije gumb: bez staklene podloge
        if #available(iOS 26.0, *) { left.hidesSharedBackground = true }
        #endif
        navigationItem.leftBarButtonItem = left
        navigationItem.rightBarButtonItem = close
    }

    override func viewDidAppear(_ animated: Bool) {
        super.viewDidAppear(animated)
        if let i = episodes.firstIndex(where: { $0.id == current }) {
            tableView.scrollToRow(at: IndexPath(row: i, section: 0), at: .middle, animated: false)
        }
    }

    override func tableView(_ tableView: UITableView, numberOfRowsInSection section: Int) -> Int { episodes.count }

    override func tableView(_ tableView: UITableView, cellForRowAt indexPath: IndexPath) -> UITableViewCell {
        let cell = tableView.dequeueReusableCell(withIdentifier: "ep", for: indexPath) as! EpisodeCell
        let e = episodes[indexPath.row]
        cell.show(e, current: e.id == current, artwork: artwork)
        return cell
    }

    override func tableView(_ tableView: UITableView, didSelectRowAt indexPath: IndexPath) {
        tableView.deselectRow(at: indexPath, animated: true)
        let e = episodes[indexPath.row]
        UIImpactFeedbackGenerator(style: .medium).impactOccurred()
        dismiss(animated: true) { [weak self] in
            self?.onPick?(e)
            self?.onDismiss?()
        }
    }
}

/// Jedan red: slika 16:9, naslov i stanje (pogledano / sada gledaš)
final class EpisodeCell: UITableViewCell {
    static let ink = UIColor(red: 11 / 255, green: 11 / 255, blue: 13 / 255, alpha: 1)
    static let ivory = UIColor(red: 245 / 255, green: 245 / 255, blue: 247 / 255, alpha: 1)
    static let soft = UIColor(white: 1, alpha: 0.62)
    private let card = UIView()
    private let thumb = UIView()
    private let still = UIImageView()
    // tamni sloj umjesto živog zamućenja: isti dojam, bez stalnog GPU rada pri pomicanju
    private let shade: UIView = { let v = UIView(); v.backgroundColor = UIColor.black.withAlphaComponent(0.55); return v }()
    private let number = UILabel()
    private let check = UIImageView(image: UIImage(systemName: "checkmark.circle.fill"))
    private let titleLabel = UILabel()
    private let subLabel = UILabel()
    private var task: Task<Void, Never>?
    private static let thumbSize = CGSize(width: 136, height: 76)

    override init(style: UITableViewCell.CellStyle, reuseIdentifier: String?) {
        super.init(style: style, reuseIdentifier: reuseIdentifier)
        backgroundColor = .clear
        selectionStyle = .none

        card.layer.cornerRadius = 16
        card.layer.cornerCurve = .continuous
        card.translatesAutoresizingMaskIntoConstraints = false
        contentView.addSubview(card)

        thumb.backgroundColor = UIColor.white.withAlphaComponent(0.06)
        thumb.layer.cornerRadius = 10
        thumb.layer.cornerCurve = .continuous
        thumb.clipsToBounds = true
        thumb.translatesAutoresizingMaskIntoConstraints = false
        card.addSubview(thumb)

        for v in [still, shade, number] as [UIView] {
            v.translatesAutoresizingMaskIntoConstraints = false
            thumb.addSubview(v)
            NSLayoutConstraint.activate([
                v.leadingAnchor.constraint(equalTo: thumb.leadingAnchor), v.trailingAnchor.constraint(equalTo: thumb.trailingAnchor),
                v.topAnchor.constraint(equalTo: thumb.topAnchor), v.bottomAnchor.constraint(equalTo: thumb.bottomAnchor),
            ])
        }
        still.contentMode = .scaleAspectFill
        still.clipsToBounds = true
        number.font = .systemFont(ofSize: 28, weight: .semibold)
        number.textAlignment = .center

        check.tintColor = Self.ivory
        check.preferredSymbolConfiguration = UIImage.SymbolConfiguration(pointSize: 18, weight: .semibold)
        check.layer.shadowColor = UIColor.black.cgColor
        check.layer.shadowOpacity = 0.5
        check.layer.shadowRadius = 3
        check.layer.shadowOffset = .zero
        check.translatesAutoresizingMaskIntoConstraints = false
        thumb.addSubview(check)

        titleLabel.font = .systemFont(ofSize: 16, weight: .semibold)
        titleLabel.numberOfLines = 2
        subLabel.font = .systemFont(ofSize: 13, weight: .medium)
        let text = UIStackView(arrangedSubviews: [titleLabel, subLabel])
        text.axis = .vertical
        text.spacing = 3
        text.translatesAutoresizingMaskIntoConstraints = false
        card.addSubview(text)

        NSLayoutConstraint.activate([
            card.leadingAnchor.constraint(equalTo: contentView.leadingAnchor, constant: 12),
            card.trailingAnchor.constraint(equalTo: contentView.trailingAnchor, constant: -12),
            card.topAnchor.constraint(equalTo: contentView.topAnchor, constant: 4),
            card.bottomAnchor.constraint(equalTo: contentView.bottomAnchor, constant: -4),
            thumb.leadingAnchor.constraint(equalTo: card.leadingAnchor, constant: 8),
            thumb.centerYAnchor.constraint(equalTo: card.centerYAnchor),
            thumb.widthAnchor.constraint(equalToConstant: Self.thumbSize.width),
            thumb.heightAnchor.constraint(equalToConstant: Self.thumbSize.height),
            check.trailingAnchor.constraint(equalTo: thumb.trailingAnchor, constant: -6),
            check.topAnchor.constraint(equalTo: thumb.topAnchor, constant: 6),
            text.leadingAnchor.constraint(equalTo: thumb.trailingAnchor, constant: 14),
            text.trailingAnchor.constraint(equalTo: card.trailingAnchor, constant: -14),
            text.centerYAnchor.constraint(equalTo: card.centerYAnchor),
        ])
    }

    required init?(coder: NSCoder) { fatalError("init(coder:) nije podržan") }

    override func setHighlighted(_ highlighted: Bool, animated: Bool) {
        super.setHighlighted(highlighted, animated: animated)
        UIView.animate(withDuration: highlighted ? 0.05 : 0.2) {
            self.card.transform = highlighted ? CGAffineTransform(scaleX: 0.98, y: 0.98) : .identity
            self.card.alpha = highlighted ? 0.8 : 1
        }
    }

    func show(_ e: VlcEpisode, current: Bool, artwork: URL?) {
        let n = e.label.components(separatedBy: "E").last ?? ""
        // "Epizoda 3" ne govori ništa više od oznake: tada je naslov sama oznaka
        let generic = e.title.isEmpty || e.title.range(of: #"^Epizoda \d+$"#, options: .regularExpression) != nil
        let dim = e.watched && !current
        titleLabel.text = generic ? "Epizoda \(n)" : e.title
        titleLabel.textColor = Self.ivory.withAlphaComponent(dim ? 0.6 : 1)
        let state = current ? "sada gledaš" : e.watched ? "pogledano" : nil
        subLabel.text = [generic ? nil : e.label, state].compactMap { $0 }.joined(separator: " · ")
        subLabel.isHidden = subLabel.text?.isEmpty ?? true
        subLabel.textColor = Self.soft
        card.backgroundColor = current ? UIColor.white.withAlphaComponent(0.1) : .clear
        check.isHidden = !dim
        accessibilityLabel = [titleLabel.text, subLabel.text].compactMap { $0 }.joined(separator: ", ")

        let hasStill = e.still != nil
        shade.isHidden = hasStill
        number.isHidden = hasStill
        number.text = n
        number.textColor = Self.ivory.withAlphaComponent(dim ? 0.35 : 0.9)
        still.alpha = dim ? 0.55 : 1
        still.image = nil
        task?.cancel()
        guard let url = e.still ?? artwork else { return }
        let scale = UIScreen.main.scale
        let px = CGSize(width: Self.thumbSize.width * scale, height: Self.thumbSize.height * scale)
        if let c = LtImages.shared.cached(LtImages.key(url, px)) { still.image = c; return }
        task = Task { [weak self] in
            let img = await LtImages.shared.load(url, px: px, fill: true)
            guard !Task.isCancelled, let self = self else { return }
            UIView.transition(with: self.still, duration: 0.2, options: .transitionCrossDissolve) { self.still.image = img }
        }
    }

    override func prepareForReuse() {
        super.prepareForReuse()
        task?.cancel()
        still.image = nil
    }
}
