import UIKit

/// Popis epizoda sezone unutar playera (list s dna zaslona)
final class EpisodeListController: UITableViewController {
    var onPick: ((VlcEpisode) -> Void)?
    var onDismiss: (() -> Void)?
    private let episodes: [VlcEpisode]
    private let current: String?
    private var images: [Int: UIImage] = [:]
    private var loading: Set<Int> = []

    init(episodes: [VlcEpisode], current: String?) {
        self.episodes = episodes
        self.current = current
        super.init(style: .insetGrouped)
    }

    required init?(coder: NSCoder) { fatalError("init(coder:) nije podržan") }

    override func viewDidLoad() {
        super.viewDidLoad()
        title = "Epizode"
        tableView.register(UITableViewCell.self, forCellReuseIdentifier: "ep")
        tableView.rowHeight = UITableView.automaticDimension
        navigationItem.rightBarButtonItem = UIBarButtonItem(systemItem: .close, primaryAction: UIAction { [weak self] _ in
            self?.dismiss(animated: true) { self?.onDismiss?() }
        })
    }

    override func viewDidAppear(_ animated: Bool) {
        super.viewDidAppear(animated)
        if let i = episodes.firstIndex(where: { $0.id == current }) {
            tableView.scrollToRow(at: IndexPath(row: i, section: 0), at: .middle, animated: false)
        }
    }

    override func tableView(_ tableView: UITableView, numberOfRowsInSection section: Int) -> Int { episodes.count }

    override func tableView(_ tableView: UITableView, cellForRowAt indexPath: IndexPath) -> UITableViewCell {
        let cell = tableView.dequeueReusableCell(withIdentifier: "ep", for: indexPath)
        let e = episodes[indexPath.row]
        let isCurrent = e.id == current
        var c = UIListContentConfiguration.subtitleCell()
        c.text = e.title
        c.textProperties.font = .systemFont(ofSize: 16, weight: .semibold)
        c.textProperties.numberOfLines = 2
        c.textProperties.color = isCurrent ? UIColor(red: 214 / 255, green: 169 / 255, blue: 92 / 255, alpha: 1) : .label
        c.secondaryText = isCurrent ? "\(e.label) · sada gledaš" : e.watched ? "\(e.label) · pogledano" : e.label
        c.secondaryTextProperties.color = .secondaryLabel
        c.textToSecondaryTextVerticalPadding = 3
        c.image = images[indexPath.row] ?? placeholder
        c.imageProperties.maximumSize = CGSize(width: 120, height: 68)
        c.imageProperties.reservedLayoutSize = CGSize(width: 120, height: 68)
        c.imageProperties.cornerRadius = 8
        c.imageToTextPadding = 14
        cell.contentConfiguration = c
        cell.accessoryType = e.watched && !isCurrent ? .checkmark : .none
        cell.tintColor = UIColor(red: 214 / 255, green: 169 / 255, blue: 92 / 255, alpha: 1)
        load(indexPath.row)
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

    private lazy var placeholder: UIImage = UIGraphicsImageRenderer(size: CGSize(width: 120, height: 68)).image { ctx in
        UIColor(white: 0.18, alpha: 1).setFill()
        ctx.fill(CGRect(x: 0, y: 0, width: 120, height: 68))
    }

    private func load(_ row: Int) {
        guard images[row] == nil, !loading.contains(row), let url = episodes[row].still else { return }
        loading.insert(row)
        URLSession.shared.dataTask(with: url) { [weak self] data, _, _ in
            guard let data = data, let img = UIImage(data: data) else { return }
            DispatchQueue.main.async {
                guard let self = self else { return }
                self.images[row] = img
                self.tableView.reloadRows(at: [IndexPath(row: row, section: 0)], with: .none)
            }
        }.resume()
    }
}
