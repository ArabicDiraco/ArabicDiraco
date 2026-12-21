import 'package:flutter/material.dart';
import 'package:flutter_carousel_widget/flutter_carousel_widget.dart';
import 'package:on_property/components/home_componets.dart';
import 'package:on_property/components/textfield_with_filter.dart';
import 'package:on_property/utils/colorscheme.dart';
import 'package:on_property/utils/constants.dart';

class Home extends StatelessWidget {
  @override
  Widget build(BuildContext context) {
    final deviceSize = MediaQuery.of(context).size;
    return Scaffold(
      backgroundColor: Colors.grey[100],
      body: SingleChildScrollView(
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            textFieldWithFilter(context: context),
            Padding(
              padding: const EdgeInsets.only(left: 8.0, right: 8.0, top: 18.0),
              child: Row(
                mainAxisAlignment: MainAxisAlignment.spaceBetween,
                children: [
                  Text(
                    'Latest Projects',
                    style: kh3,
                  ),
                  GestureDetector(
                    onTap: () {
                      Navigator.pushNamed(context, 'SeeAllScreen');
                    },
                    child: Text(
                      'SEE ALL',
                      style: TextStyle(
                          fontWeight: FontWeight.bold, color: primaryColor),
                    ),
                  )
                ],
              ),
            ),

            listForSecondComponent(),

            /*.............Carousal..........................*/

            // appCarousal(context),
            Padding(
              padding: EdgeInsets.all(8.0),
              child: Container(
                constraints: BoxConstraints(
                  maxHeight: MediaQuery.of(context).size.width,
                ),
                child: FlutterCarousel(
                    options: CarouselOptions(
                      autoPlay: true,
                      autoPlayInterval: const Duration(seconds: 3),
                      disableCenter: true,
                      viewportFraction: deviceSize.width > 800.0 ? 0.8 : 1.0,
                      height: deviceSize.height * 0.34,
                      indicatorMargin: 12.0,
                      enableInfiniteScroll: true,
                      slideIndicator: const CircularSlideIndicator(
                        indicatorRadius: 5,
                        itemSpacing: 25,
                      ),
                    ),
                    items: [
                      CrouserImage('assets/images/carousal1.jpg'),
                      CrouserImage('assets/images/carousal2.jpg'),
                      CrouserImage('assets/images/carousal3.jpg'),
                      CrouserImage('assets/images/house1.jpg'),
                    ]
                    // sliders,
                    ),
              ),
            ),
            Padding(
              padding: const EdgeInsets.only(
                  left: 8.0, right: 8.0, top: 30.0, bottom: 10),
              child: Row(
                mainAxisAlignment: MainAxisAlignment.spaceBetween,
                children: [
                  Text(
                    'Properties Near You',
                    style: kh3,
                  ),
                  GestureDetector(
                    onTap: () {
                      Navigator.pushNamed(context, 'SeeAllScreen');
                    },
                    child: Text(
                      'SEE ALL',
                      style: TextStyle(
                          fontWeight: FontWeight.bold, color: primaryColor),
                    ),
                  )
                ],
              ),
            ),
            Container(
              child: listForThirdComponent(),
            )
          ],
        ),
      ),
    );
  }

  Widget CrouserImage(String ImagePath) {
    return ClipRRect(
      borderRadius: BorderRadius.circular(12.0),
      child: Container(
        decoration: BoxDecoration(
          image: DecorationImage(
            image: AssetImage(ImagePath),
            fit: BoxFit.fill,
          ),
        ),
      ),
    );
  }
}
